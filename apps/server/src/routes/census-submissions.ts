import { createDb } from "@juveco/db";
import { censusSubmissions } from "@juveco/db/schema/census-submissions";
import {
  CENSUS_CAPTCHA_MESSAGE,
  CENSUS_SUBMISSIONS_PER_HOUR,
  CENSUS_SUBMITTER_NAME_MESSAGE,
  CENSUS_TOO_MANY_MESSAGE,
} from "@juveco/shared/census-submissions";
import { fullName } from "@juveco/shared/people";
import { DOCUMENT_NUMBER_INVALID_MESSAGE, isValidDocumentNumber } from "@juveco/shared/user-profiles";
import { and, count, eq, gt } from "drizzle-orm";
import { Hono } from "hono";

import type { TAppEnv } from "../lib/app-env";
import { hashIp, verifyCaptcha } from "../lib/captcha";
import { censusApproveSchema, censusRejectSchema, censusSubmissionSchema } from "../lib/census-submission-input";
import {
  type ISubmissionAuthor,
  approveSubmission,
  createSubmission,
  findSubmissionDetail,
  findSubmitterName,
  listSubmissions,
  rejectSubmission,
} from "../lib/census-submissions";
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
  SUBMISSION: "/census-submissions/:id",
  APPROVE: "/census-submissions/:id/approve",
  REJECT: "/census-submissions/:id/reject",
} as const;

const HOUR_MS = 60 * 60 * 1000;
const TOO_MANY_REQUESTS = 429;

const ipOf = (header: string | undefined): string | null => header ?? null;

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

  .post(CENSUS_ROUTES.PUBLIC_SUBMIT, validateJson(censusSubmissionSchema), async (context) => {
    const body = context.req.valid("json");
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
    return ok(context, { id }, 201);
  })

  .get(CENSUS_ROUTES.SUBMISSIONS, requireAuth, async (context) => ok(context, await listSubmissions(createDb())))

  .get(CENSUS_ROUTES.SUBMISSION, requireAuth, async (context) =>
    ok(context, await findSubmissionDetail(createDb(), context.req.param("id"))),
  )

  .post(CENSUS_ROUTES.APPROVE, requireAuth, validateJson(censusApproveSchema), async (context) => {
    const { mergeUserIds } = context.req.valid("json");
    const dwellingId = await approveSubmission(createDb(), context.req.param("id"), context.get("user").id, mergeUserIds);
    return ok(context, { dwellingId });
  })

  .post(CENSUS_ROUTES.REJECT, requireAuth, validateJson(censusRejectSchema), async (context) => {
    const { reason } = context.req.valid("json");
    const db = createDb();
    const id = context.req.param("id");
    await rejectSubmission(db, id, context.get("user").id, reason);
    return ok(context, await findSubmissionDetail(db, id));
  });
