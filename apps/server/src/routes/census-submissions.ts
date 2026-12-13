import { createDb } from "@juveco/db";
import { censusSubmissions } from "@juveco/db/schema/census-submissions";
import {
  CENSUS_CAPTCHA_MESSAGE,
  CENSUS_SUBMISSIONS_PER_HOUR,
  CENSUS_SUBMITTER_NAME_MESSAGE,
  CENSUS_TOO_MANY_MESSAGE,
} from "@juveco/shared/census-submissions";
import { fullName } from "@juveco/shared/people";
import { type ICensusSubmitResult, PAYLOAD_FIELD } from "@juveco/shared/photos";
import { DOCUMENT_NUMBER_INVALID_MESSAGE, isValidDocumentNumber } from "@juveco/shared/user-profiles";
import { and, count, eq, gt } from "drizzle-orm";
import { Hono, type HonoRequest } from "hono";

import type { TAppEnv } from "../lib/app-env";
import { hashIp, verifyCaptcha } from "../lib/captcha";
import {
  type TCensusSubmissionBody,
  censusApproveSchema,
  censusDwellingUpdateSchema,
  censusMembersUpdateSchema,
  censusRejectSchema,
  censusSubmissionSchema,
} from "../lib/census-submission-input";
import {
  type ISubmissionAuthor,
  addSubmissionPhotos,
  approveSubmission,
  attachSubmissionPhotos,
  createSubmission,
  findSubmissionDetail,
  findSubmitterName,
  listOpenSubmissionSheets,
  listSubmissionPhotos,
  listSubmissions,
  markSubmissionNotified,
  rejectSubmission,
  removeSubmissionPhoto,
  submissionPhotoResponse,
  updateSubmissionDwelling,
  updateSubmissionMembers,
} from "../lib/census-submissions";
import { assertValidPhotos, photosFromBody } from "../lib/photo-uploads";
import { assertNeighborhoodInScope, filterInScope, placeScopeOf, requireInScope } from "../lib/place-scope";
import { lookupDocument } from "../lib/document-lookup";
import { AppError, badRequest } from "../lib/errors";
import { phoneSchema, toPhoneResource } from "../lib/phone-input";
import { assertPublicLookupAllowed } from "../lib/public-rate-limit";
import { ok } from "../lib/response";
import { validateJson } from "../lib/validator";
import { requireAuth } from "../middleware/require-role";

export const CENSUS_ROUTES = {
  /* Públicos: sin sesión. */
  PUBLIC_SUBMIT: "/public/census-submissions",
  PUBLIC_DOCUMENT_LOOKUP: "/public/census-submissions/document-lookup",
  PUBLIC_SUBMITTER: "/public/census-submissions/submitter",
  SUBMISSIONS: "/census-submissions",
  SHEETS: "/census-submissions/sheets",
  SUBMISSION: "/census-submissions/:id",
  APPROVE: "/census-submissions/:id/approve",
  REJECT: "/census-submissions/:id/reject",
  NOTIFIED: "/census-submissions/:id/notified",
  MEMBERS: "/census-submissions/:id/members",
  DWELLING: "/census-submissions/:id/dwelling",
  PHOTOS: "/census-submissions/:id/photos",
  PHOTO: "/census-submissions/:id/photos/:fileId",
} as const;

/* Un brigadista con pueblos asignados solo ve las solicitudes de esos pueblos (Thony, 2026-12-10). */
const submissionInScope = requireInScope(
  async (id) =>
    (
      await createDb()
        .select({ neighborhoodId: censusSubmissions.neighborhoodId })
        .from(censusSubmissions)
        .where(eq(censusSubmissions.id, id))
        .get()
    )?.neighborhoodId,
);

const HOUR_MS = 60 * 60 * 1000;
const TOO_MANY_REQUESTS = 429;
const INVALID_INPUT_MESSAGE = "Revisa los datos enviados.";
const MULTIPART = "multipart/form-data";

const ipOf = (header: string | undefined): string | null => header ?? null;

const parseJson = (raw: string): unknown => {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
};

/**
 * Lo enviado y sus fotos. Con fotos llega como `multipart/form-data`: el JSON en `payload` y los
 * archivos en `photos`. Se valida igual que el JSON solo, con el primer mensaje de zod.
 */
const parseSubmission = async (request: HonoRequest): Promise<{ body: TCensusSubmissionBody; photos: File[] }> => {
  const isMultipart = (request.header("content-type") ?? "").startsWith(MULTIPART);
  const form = isMultipart ? await request.parseBody({ all: true }) : null;
  const rawPayload = form ? form[PAYLOAD_FIELD] : await request.json().catch(() => null);
  const parsed = censusSubmissionSchema.safeParse(typeof rawPayload === "string" ? parseJson(rawPayload) : rawPayload);
  if (!parsed.success) {
    throw badRequest(parsed.error.issues[0]?.message ?? INVALID_INPUT_MESSAGE);
  }
  const photos = form ? photosFromBody(form) : [];
  assertValidPhotos(photos);
  return { body: parsed.data, photos };
};

/**
 * Solicitudes de empadronamiento (decisión 11). Cualquiera envía desde el formulario público; un
 * admin revisa y aprueba (crea la vivienda, las personas y la familia) o rechaza con motivo.
 */
export const censusSubmissionRoutes = new Hono<TAppEnv>()
  /*
    Autocompletar por DNI en el formulario público (lo pidió Thony para que el equipo llene más
    rápido). Es la misma consulta que usa el panel, frenada por conexión para que no sirva para
    recorrer DNIs.
  */
  .get(CENSUS_ROUTES.PUBLIC_DOCUMENT_LOOKUP, async (context) => {
    const documentNumber = (context.req.query("documentNumber") ?? "").trim();
    if (!isValidDocumentNumber(documentNumber)) {
      throw badRequest(DOCUMENT_NUMBER_INVALID_MESSAGE);
    }
    await assertPublicLookupAllowed(ipOf(context.req.header("cf-connecting-ip")));
    return ok(context, await lookupDocument(documentNumber));
  })

  /* El nombre con el que ese celular ya envió antes: solo de quienes llenaron el formulario. */
  .get(CENSUS_ROUTES.PUBLIC_SUBMITTER, async (context) => {
    const parsed = phoneSchema.safeParse({
      countryPrefix: context.req.query("countryPrefix") ?? "",
      number: context.req.query("number") ?? "",
    });
    if (!parsed.success || !parsed.data) {
      return ok(context, null);
    }
    await assertPublicLookupAllowed(ipOf(context.req.header("cf-connecting-ip")));
    return ok(context, await findSubmitterName(createDb(), parsed.data));
  })

  /* JSON, o `multipart/form-data` cuando lleva fotos (el JSON va en el campo `payload`). */
  .post(CENSUS_ROUTES.PUBLIC_SUBMIT, async (context) => {
    const { body, photos } = await parseSubmission(context.req);
    const ip = ipOf(context.req.header("cf-connecting-ip"));

    /* Con sesión (un admin en campo) no se pide contacto ni captcha: ya se sabe quién es. */
    const sessionData = await context.var.auth.api.getSession({ headers: context.req.raw.headers });
    const person = sessionData?.user.person ?? null;
    const author: ISubmissionAuthor | null = person
      ? { userId: person.id, name: fullName(person), phone: toPhoneResource(person) }
      : body.submitter
        ? { userId: null, name: body.submitter.name, phone: body.submitter.phone }
        : null;
    if (!author) {
      throw badRequest(CENSUS_SUBMITTER_NAME_MESSAGE);
    }

    if (!person && !(await verifyCaptcha(body.captchaToken, ip))) {
      throw badRequest(CENSUS_CAPTCHA_MESSAGE);
    }

    /* Límite por conexión: frena el spam sin estorbar a un voluntario que censa casa por casa. */
    const db = createDb();
    const ipHash = await hashIp(ip);
    if (ipHash) {
      const recent = await db
        .select({ total: count() })
        .from(censusSubmissions)
        .where(and(eq(censusSubmissions.ipHash, ipHash), gt(censusSubmissions.createdAt, new Date(Date.now() - HOUR_MS))))
        .get();
      if ((recent?.total ?? 0) >= CENSUS_SUBMISSIONS_PER_HOUR) {
        throw new AppError(TOO_MANY_REQUESTS, CENSUS_TOO_MANY_MESSAGE);
      }
    }

    const id = await createSubmission(db, body, author, ipHash);
    const isPhotosSaved = await attachSubmissionPhotos(db, id, photos);
    return ok<ICensusSubmitResult>(context, { id, isPhotosFailed: !isPhotosSaved }, 201);
  })

  .get(CENSUS_ROUTES.SUBMISSIONS, requireAuth, async (context) =>
    ok(
      context,
      filterInScope(placeScopeOf(context), await listSubmissions(createDb()), (submission) => submission.neighborhood.id),
    ),
  )

  /* Antes que `/:id`: si no, «sheets» se leería como un id. */
  .get(CENSUS_ROUTES.SHEETS, requireAuth, async (context) =>
    ok(
      context,
      filterInScope(
        placeScopeOf(context),
        await listOpenSubmissionSheets(createDb()),
        (submission) => submission.payload.dwelling.neighborhoodId,
      ),
    ),
  )

  .get(CENSUS_ROUTES.SUBMISSION, requireAuth, submissionInScope, async (context) =>
    ok(context, await findSubmissionDetail(createDb(), context.req.param("id"))),
  )

  .get(CENSUS_ROUTES.PHOTOS, requireAuth, submissionInScope, async (context) =>
    ok(context, await listSubmissionPhotos(createDb(), context.req.param("id"))),
  )

  /* Antes de aprobar: agregar o quitar fotos. Cada escritura responde la lista completa. */
  .post(CENSUS_ROUTES.PHOTOS, requireAuth, submissionInScope, async (context) => {
    const files = photosFromBody(await context.req.parseBody({ all: true }));
    return ok(context, await addSubmissionPhotos(createDb(), context.req.param("id"), files), 201);
  })

  /* La imagen pasa por acá: los archivos de Drive son privados. */
  .get(CENSUS_ROUTES.PHOTO, requireAuth, submissionInScope, async (context) =>
    submissionPhotoResponse(createDb(), context.req.param("id"), context.req.param("fileId")),
  )

  .delete(CENSUS_ROUTES.PHOTO, requireAuth, submissionInScope, async (context) =>
    ok(context, await removeSubmissionPhoto(createDb(), context.req.param("id"), context.req.param("fileId"))),
  )

  .post(CENSUS_ROUTES.APPROVE, requireAuth, submissionInScope, validateJson(censusApproveSchema), async (context) => {
    const { mergeUserIds } = context.req.valid("json");
    const dwellingId = await approveSubmission(createDb(), context.req.param("id"), context.get("user").id, mergeUserIds);
    return ok(context, { dwellingId });
  })

  /* Antes de aprobar: corregir la vivienda (barrio, mapa, medidor…). Devuelve la solicitud al día. */
  .put(CENSUS_ROUTES.DWELLING, requireAuth, submissionInScope, validateJson(censusDwellingUpdateSchema), async (context) => {
    const { dwelling } = context.req.valid("json");
    /* Tampoco se puede mandar a un pueblo que no es suyo. */
    assertNeighborhoodInScope(placeScopeOf(context), dwelling.neighborhoodId);
    const db = createDb();
    const id = context.req.param("id");
    await updateSubmissionDwelling(db, id, dwelling);
    return ok(context, await findSubmissionDetail(db, id));
  })

  /* Antes de aprobar: corregir, quitar o agregar personas. Devuelve la solicitud con sus coincidencias nuevas. */
  .put(CENSUS_ROUTES.MEMBERS, requireAuth, submissionInScope, validateJson(censusMembersUpdateSchema), async (context) => {
    const { members } = context.req.valid("json");
    const db = createDb();
    const id = context.req.param("id");
    await updateSubmissionMembers(db, id, members);
    return ok(context, await findSubmissionDetail(db, id));
  })

  /* Ya se le mandó a la familia el mensaje de confirmación: pasa a «En revisión». */
  .post(CENSUS_ROUTES.NOTIFIED, requireAuth, submissionInScope, async (context) => {
    const db = createDb();
    const id = context.req.param("id");
    await markSubmissionNotified(db, id, context.get("user").id);
    return ok(context, await findSubmissionDetail(db, id));
  })

  .post(CENSUS_ROUTES.REJECT, requireAuth, submissionInScope, validateJson(censusRejectSchema), async (context) => {
    const { reason } = context.req.valid("json");
    const db = createDb();
    const id = context.req.param("id");
    await rejectSubmission(db, id, context.get("user").id, reason);
    return ok(context, await findSubmissionDetail(db, id));
  });
