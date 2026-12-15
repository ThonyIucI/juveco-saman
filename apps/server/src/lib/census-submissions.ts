import type { createDb } from "@juveco/db";
import { censusEvents } from "@juveco/db/schema/census-events";
import { censusSubmissions } from "@juveco/db/schema/census-submissions";
import { dwellings } from "@juveco/db/schema/dwellings";
import { families, familyMembers } from "@juveco/db/schema/families";
import { users } from "@juveco/db/schema/users";
import { ECensusEventType } from "@juveco/shared/census-events";
import {
  CENSUS_MERGE_DUPLICATE_MESSAGE,
  CENSUS_MERGE_INVALID_MESSAGE,
  CENSUS_NOT_FOUND_MESSAGE,
  CENSUS_NOT_PENDING_MESSAGE,
  CENSUS_REPEATED_DOCUMENT_MESSAGE,
  CENSUS_REPEATED_PHONE_MESSAGE,
  ECensusSubmissionStatus,
  type ICensusMemberCandidate,
  type ICensusMemberMatch,
  type ICensusSubmissionDetailResource,
  type ICensusSubmissionResource,
  type ICensusSubmissionSheetResource,
  type ICensusSubmitterLookup,
  censusMemberTakenMessage,
  familyIndexOf,
  isOpenSubmissionStatus,
} from "@juveco/shared/census-submissions";
import {
  type ICompleteness,
  type ICompletenessFamily,
  type TCompletenessPerson,
  completenessOf,
} from "@juveco/shared/completeness";
import { EFamilyRelationship, familyNameOf as familyLabelOf } from "@juveco/shared/families";
import { neighborhoodOf } from "@juveco/shared/neighborhoods";
import { fullName } from "@juveco/shared/people";
import type { IPhone } from "@juveco/shared/phones";
import { type IPhotoResource, PHOTO_NOT_FOUND_MESSAGE } from "@juveco/shared/photos";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";

import { findCandidates, mergedPersonBody } from "./census-candidates";
import { censusEventValues, loadSubmissionHistory } from "./census-events";
import type {
  TCensusDwellingUpdateBody,
  TCensusMembersUpdateBody,
  TCensusSubmissionBody,
} from "./census-submission-input";
import { nextCodeOf } from "./dwelling-codes";
import { DEFAULT_RELATIONSHIP, contactColumns } from "./dwelling-members";
import { dwellingCodeOf } from "./dwelling-resources";
import { badRequest, conflict, notFound } from "./errors";
import {
  createPendingFolder,
  isDriveConfigured,
  isFileInFolder,
  listFiles,
  moveToRootAndRename,
  trashFile,
} from "./google-drive";
import { newId } from "./ids";
import { assertPersonAvailable, personInsertStatements, personUpdateStatements } from "./person-records";
import { assertValidPhotos, dwellingFolderName, photoResponse, uploadPhotos, withDrive } from "./photo-uploads";
import { findUserByDocument, loadUserProfile } from "./user-profiles";

type TDb = ReturnType<typeof createDb>;
type TStatement = BatchItem<"sqlite">;
type TUserRow = typeof users.$inferSelect;
type TSubmissionRow = typeof censusSubmissions.$inferSelect;
type TPayload = TSubmissionRow["payload"];

/* El jefe de la primera familia, o la primera persona si nadie lo es. */
const headNameOf = (payload: Pick<TPayload, "members">): string => {
  const head =
    payload.members.find((member) => member.isHead && familyIndexOf(member) === 0) ?? payload.members[0];
  return head ? fullName(head.person) : "";
};

type TPayloadMember = TPayload["members"][number];

const toCompletenessPerson = ({ person }: TPayloadMember): TCompletenessPerson => ({
  firstName: person.firstName,
  paternalLastName: person.paternalLastName,
  maternalLastName: person.maternalLastName,
  documentNumber: person.details?.documentNumber ?? null,
  birthDate: person.details?.birthDate ?? null,
  gender: person.details?.gender ?? null,
  conditions: person.details?.conditions ?? [],
  gestationMonths: person.details?.gestationMonths ?? null,
  disabilityType: person.details?.disabilityType ?? null,
  disabilityOther: person.details?.disabilityOther ?? null,
  chronicIllness: person.details?.chronicIllness ?? null,
});

/* Las familias de la solicitud por su número (0, 1…). */
const toCompletenessFamilies = (payload: TPayload): ICompletenessFamily[] => {
  const indexes = [...new Set(payload.members.map(familyIndexOf))].sort((first, second) => first - second);
  return indexes.map((index) => {
    const members = payload.members.filter((member) => familyIndexOf(member) === index);
    const head = members.find((member) => member.isHead);
    return {
      name: familyLabelOf(head?.person),
      hasHead: head !== undefined,
      hasLivelihood: (head?.livelihood?.livelihoods.length ?? 0) > 0,
      members: members.map(toCompletenessPerson),
    };
  });
};

/*
  Como en la vivienda (Thony, 2026-12-14): de toda la casa. Algún integrante con celular, el
  contacto alternativo o el celular de quien llenó la ficha.
*/
const isSubmissionReachable = (row: TSubmissionRow): boolean =>
  row.payload.members.some((member) => Boolean(member.person.phone)) ||
  Boolean(row.payload.contact) ||
  submitterPhoneOf(row) !== null;

const completenessOfSubmission = (row: TSubmissionRow): ICompleteness =>
  completenessOf({
    dwelling: row.payload.dwelling,
    hasPhotos: row.photosFolderId !== null,
    hasContact: isSubmissionReachable(row),
    families: toCompletenessFamilies(row.payload),
  });

const toResource = (row: TSubmissionRow): ICensusSubmissionResource => {
  const neighborhood = neighborhoodOf(row.neighborhoodId);
  return {
    id: row.id,
    status: row.status,
    neighborhood: { id: row.neighborhoodId, name: neighborhood?.name ?? row.neighborhoodId },
    headName: row.headName,
    memberCount: row.memberCount,
    submitterName: row.submitterName,
    completeness: completenessOfSubmission(row),
    createdAt: row.createdAt.toISOString(),
  };
};

/** Quien envía: la persona con sesión, o lo que escribió en el último paso. */
export interface ISubmissionAuthor {
  userId: string | null;
  name: string;
  phone: IPhone | null;
}

/** Guarda lo que llegó del formulario público, sin tocar usuarios ni viviendas. */
export const createSubmission = async (
  db: TDb,
  body: TCensusSubmissionBody,
  author: ISubmissionAuthor,
  ipHash: string | null,
): Promise<string> => {
  const { captchaToken: _captchaToken, ...submitted } = body;
  /* Lo validado por zod deja opcionales (`undefined`) que el tipo guardado escribe como `null`. */
  const payload = submitted as TPayload;
  const id = newId();
  await db.batch([
    db.insert(censusSubmissions).values({
      id,
      neighborhoodId: payload.dwelling.neighborhoodId,
      payload,
      headName: headNameOf(payload),
      memberCount: payload.members.length,
      submitterName: author.name,
      submitterCountryPrefix: author.phone?.countryPrefix ?? null,
      submitterPhone: author.phone?.number ?? null,
      submittedBy: author.userId,
      ipHash,
    }),
    db
      .insert(censusEvents)
      .values(censusEventValues({ type: ECensusEventType.SUBMITTED, userId: author.userId, submissionId: id })),
  ]);
  return id;
};

/**
 * Sube las fotos de una solicitud recién guardada a `Pendientes/<id>`. Si Drive falla, la solicitud
 * igual queda (las personas importan más que las fotos): devuelve `false` y quien envía se entera.
 */
export const attachSubmissionPhotos = async (db: TDb, id: string, files: File[]): Promise<boolean> => {
  if (files.length === 0) {
    return true;
  }
  if (!isDriveConfigured()) {
    return false;
  }
  try {
    const folderId = await createPendingFolder(id);
    /* La carpeta se anota antes de subir: si se cae a mitad, lo que alcanzó a subir se ve igual. */
    await db.update(censusSubmissions).set({ photosFolderId: folderId }).where(eq(censusSubmissions.id, id));
    await uploadPhotos(folderId, files);
    return true;
  } catch (error) {
    console.error(error);
    return false;
  }
};

/** Las fotos de la solicitud; sin carpeta, ninguna (ni se pregunta a Drive). */
export const listSubmissionPhotos = async (db: TDb, id: string): Promise<IPhotoResource[]> => {
  const row = await findSubmissionRow(db, id);
  return row.photosFolderId ? withDrive(() => listFiles(row.photosFolderId!)) : [];
};

export const submissionPhotoResponse = async (db: TDb, id: string, fileId: string): Promise<Response> => {
  const row = await findSubmissionRow(db, id);
  return photoResponse(row.photosFolderId, fileId);
};

/** Los apellidos del jefe(a) de la primera familia, para el nombre de la carpeta. */
const headLastNamesOf = (payload: Pick<TPayload, "members">): string | null => {
  const head =
    payload.members.find((member) => member.isHead && familyIndexOf(member) === 0) ?? payload.members[0];
  const lastNames = head ? [head.person.paternalLastName, head.person.maternalLastName].filter(Boolean).join(" ") : "";
  return lastNames || null;
};

/* Lo de Drive después de aprobar o rechazar: si falla, la revisión ya quedó y solo se anota en el log. */
const tryDrive = async (run: () => Promise<void>): Promise<void> => {
  try {
    await run();
  } catch (error) {
    console.error(error);
  }
};

/** El nombre con el que ese celular ya envió alguna vez (el más reciente), para no volver a escribirlo. */
export const findSubmitterName = async (db: TDb, phone: IPhone): Promise<ICensusSubmitterLookup | null> => {
  const row = await db
    .select({ name: censusSubmissions.submitterName })
    .from(censusSubmissions)
    .where(
      and(
        eq(censusSubmissions.submitterCountryPrefix, phone.countryPrefix),
        eq(censusSubmissions.submitterPhone, phone.number),
      ),
    )
    .orderBy(desc(censusSubmissions.createdAt))
    .get();
  return row ? { name: row.name } : null;
};

/**
 * Las solicitudes, de la más antigua a la más reciente: se atienden por orden de llegada (Thony,
 * 2026-12-03). Las pendientes sin ver van antes que las en revisión (que esperan respuesta de la
 * familia). El panel las separa por estado en tabs.
 */
export const listSubmissions = async (db: TDb): Promise<ICensusSubmissionResource[]> => {
  const rows = await db.select().from(censusSubmissions).orderBy(asc(censusSubmissions.createdAt));
  const isUnseen = (row: TSubmissionRow) => row.status === ECensusSubmissionStatus.PENDING;
  return [...rows.filter(isUnseen), ...rows.filter((row) => !isUnseen(row))].map(toResource);
};

const submitterPhoneOf = (row: TSubmissionRow): IPhone | null =>
  row.submitterCountryPrefix && row.submitterPhone
    ? { countryPrefix: row.submitterCountryPrefix, number: row.submitterPhone }
    : null;

/**
 * Las solicitudes pendientes y en revisión con todo lo enviado, para sus fichas (Thony,
 * 2026-12-09): las comparten con colegas de otros pueblos. Las aprobadas ya son viviendas y salen
 * en sus propias fichas; las rechazadas no se comparten.
 */
export const listOpenSubmissionSheets = async (db: TDb): Promise<ICensusSubmissionSheetResource[]> => {
  const rows = await db
    .select()
    .from(censusSubmissions)
    .where(inArray(censusSubmissions.status, [ECensusSubmissionStatus.PENDING, ECensusSubmissionStatus.IN_REVIEW]))
    .orderBy(asc(censusSubmissions.createdAt));
  return rows.map((row) => ({
    id: row.id,
    status: row.status,
    payload: row.payload,
    submitterName: row.submitterName,
    submitterPhone: submitterPhoneOf(row),
    hasPhotos: row.photosFolderId !== null,
    createdAt: row.createdAt.toISOString(),
  }));
};

const findSubmissionRow = async (db: TDb, id: string): Promise<TSubmissionRow> => {
  const row = await db.select().from(censusSubmissions).where(eq(censusSubmissions.id, id)).get();
  if (!row) {
    throw notFound(CENSUS_NOT_FOUND_MESSAGE);
  }
  return row;
};

/* La vivienda donde ya está una persona, si integra alguna familia. */
const dwellingCodeOfUser = async (db: TDb, userId: string): Promise<string | null> => {
  const row = await db
    .select({ dwelling: dwellings })
    .from(familyMembers)
    .innerJoin(families, eq(families.id, familyMembers.familyId))
    .innerJoin(dwellings, eq(dwellings.id, families.dwellingId))
    .where(eq(familyMembers.userId, userId))
    .get();
  return row ? dwellingCodeOf(row.dwelling) : null;
};

/* Por cada persona de la solicitud: quién ya está registrado con su DNI. */
const findMatches = async (db: TDb, payload: TPayload): Promise<(ICensusMemberMatch | null)[]> =>
  Promise.all(
    payload.members.map(async (member) => {
      const documentNumber = member.person.details?.documentNumber;
      if (!documentNumber) {
        return null;
      }
      const found = await findUserByDocument(db, documentNumber);
      if (!found) {
        return null;
      }
      return {
        userId: found.user.id,
        label: fullName(found.user),
        dwellingCode: await dwellingCodeOfUser(db, found.user.id),
      };
    }),
  );

/* Parecidos (por nombre o celular) de quienes no coinciden por DNI (ítem 17 del plan). */
const candidatesOf = (db: TDb, payload: TPayload, matches: (ICensusMemberMatch | null)[]) =>
  findCandidates(
    db,
    payload.members.map((member) => member.person),
    matches.map((match) => match !== null),
    new Set(matches.flatMap((match) => (match ? [match.userId] : []))),
    (userId) => dwellingCodeOfUser(db, userId),
  );

export const findSubmissionDetail = async (db: TDb, id: string): Promise<ICensusSubmissionDetailResource> => {
  const row = await findSubmissionRow(db, id);
  const isPending = isOpenSubmissionStatus(row.status);
  const matches = await findMatches(db, row.payload);
  return {
    ...toResource(row),
    payload: row.payload,
    matches,
    /* Ya revisada no hay nada que decidir: no se busca. */
    candidates: isPending ? await candidatesOf(db, row.payload, matches) : row.payload.members.map(() => []),
    submitterPhone: submitterPhoneOf(row),
    rejectReason: row.rejectReason,
    reviewedAt: row.reviewedAt ? row.reviewedAt.toISOString() : null,
    dwellingId: row.dwellingId,
    history: await loadSubmissionHistory(db, id),
  };
};

/* Pendiente o en revisión: todavía se puede corregir, aprobar o rechazar. */
const assertPending = (row: TSubmissionRow) => {
  if (!isOpenSubmissionStatus(row.status)) {
    throw conflict(CENSUS_NOT_PENDING_MESSAGE);
  }
};

/**
 * Ya se le mandó a la familia el mensaje para que confirme sus datos: pasa a «En revisión» hasta
 * que se apruebe o se rechace. Si ya lo estaba, no cambia nada.
 */
export const markSubmissionNotified = async (db: TDb, id: string, userId: string): Promise<void> => {
  const row = await findSubmissionRow(db, id);
  assertPending(row);
  if (row.status === ECensusSubmissionStatus.IN_REVIEW) {
    return;
  }
  await db.batch([
    db
      .update(censusSubmissions)
      .set({ status: ECensusSubmissionStatus.IN_REVIEW })
      .where(and(eq(censusSubmissions.id, id), eq(censusSubmissions.status, ECensusSubmissionStatus.PENDING))),
    db.insert(censusEvents).values(censusEventValues({ type: ECensusEventType.IN_REVIEW, userId, submissionId: id })),
  ]);
};

/*
  Revisa lo que eligió el admin: cada id tiene que ser un parecido de esa misma persona, sin
  vivienda, y no repetirse. Devuelve, por posición, el parecido elegido o `null`.
*/
const resolveMerges = (
  mergeUserIds: (string | null)[],
  candidates: ICensusMemberCandidate[][],
): (ICensusMemberCandidate | null)[] => {
  const chosenIds = mergeUserIds.filter((userId): userId is string => userId !== null);
  if (new Set(chosenIds).size !== chosenIds.length) {
    throw badRequest(CENSUS_MERGE_DUPLICATE_MESSAGE);
  }
  return candidates.map((options, index) => {
    const userId = mergeUserIds[index] ?? null;
    if (userId === null) {
      return null;
    }
    const chosen = options.find((option) => option.userId === userId);
    if (!chosen) {
      throw badRequest(CENSUS_MERGE_INVALID_MESSAGE);
    }
    if (chosen.dwellingCode) {
      throw conflict(censusMemberTakenMessage(chosen.label, chosen.dwellingCode));
    }
    return chosen;
  });
};

/* Dos personas de la misma solicitud no pueden compartir DNI ni celular (son únicos en Usuarios). */
const assertNoRepeatedInPayload = (payload: TPayload) => {
  const documents = payload.members.flatMap((member) => member.person.details?.documentNumber ?? []);
  if (new Set(documents).size !== documents.length) {
    throw badRequest(CENSUS_REPEATED_DOCUMENT_MESSAGE);
  }
  const phones = payload.members.flatMap((member) =>
    member.person.phone ? [`${member.person.phone.countryPrefix}-${member.person.phone.number}`] : [],
  );
  if (new Set(phones).size !== phones.length) {
    throw badRequest(CENSUS_REPEATED_PHONE_MESSAGE);
  }
};

const findUserRow = async (db: TDb, userId: string): Promise<TUserRow> => {
  const user = await db.select().from(users).where(eq(users.id, userId)).get();
  if (!user) {
    throw badRequest(CENSUS_MERGE_INVALID_MESSAGE);
  }
  return user;
};

const hasPhone = (user: { countryPrefix: string | null; phone: string | null }): boolean =>
  Boolean(user.countryPrefix && user.phone);

/** Cómo entra cada persona de la solicitud: su id, sus escrituras y si tendrá celular. */
interface IPlannedMember {
  userId: string;
  statements: TStatement[];
  hasPhone: boolean;
}

/*
  Solo lee y revisa: ya registrada (por DNI o porque el admin dijo «es la misma»), que se actualiza
  con lo de la solicitud; o nueva, que se crea. Las guardias de celular, usuario y DNI corren acá,
  antes de escribir nada.
*/
const planMember = async (
  db: TDb,
  person: TPayload["members"][number]["person"],
  match: ICensusMemberMatch | null,
  merge: ICensusMemberCandidate | null,
): Promise<IPlannedMember> => {
  const existingUserId = match?.userId ?? merge?.userId ?? null;
  if (existingUserId) {
    const current = await findUserRow(db, existingUserId);
    const body = mergedPersonBody(current, await loadUserProfile(db, current.id), person);
    await assertPersonAvailable(db, body, current.id);
    return {
      userId: current.id,
      statements: personUpdateStatements(db, current.id, body),
      hasPhone: hasPhone(current) || Boolean(body.phone),
    };
  }
  await assertPersonAvailable(db, person);
  const userId = newId();
  return { userId, statements: personInsertStatements(db, userId, person), hasPhone: person.phone !== null };
};

/*
  Una familia por cada grupo de la solicitud, con sus integrantes. La validación deja exactamente un
  jefe por familia. El contacto alternativo es de la primera familia (si su jefe no tiene celular).
*/
const familyStatements = (
  db: TDb,
  dwellingId: string,
  payload: TPayload,
  planned: IPlannedMember[],
): TStatement[] => {
  const familyIndexes = [...new Set(payload.members.map(familyIndexOf))].sort((first, second) => first - second);
  return familyIndexes.flatMap((familyIndex, position) => {
    const familyId = newId();
    const indexes = payload.members.flatMap((member, index) => (familyIndexOf(member) === familyIndex ? [index] : []));
    const headIndex = indexes.find((index) => payload.members[index]!.isHead) ?? indexes[0]!;
    /* Los medios de vida de la familia vienen en la ficha de su jefe(a). */
    const livelihood = payload.members[headIndex]?.livelihood;
    return [
      db.insert(families).values({
        id: familyId,
        dwellingId,
        ...contactColumns(position === 0 ? payload.contact : null, planned[headIndex]?.hasPhone ?? false),
        livelihoods: livelihood?.livelihoods ?? [],
        activityType: livelihood?.activityType ?? null,
      }),
      db.insert(familyMembers).values(
        indexes.map((index) => ({
          id: newId(),
          familyId,
          userId: planned[index]!.userId,
          relationship:
            index === headIndex
              ? EFamilyRelationship.HEAD
              : (payload.members[index]!.relationship ?? DEFAULT_RELATIONSHIP),
        })),
      ),
    ];
  });
};

/**
 * Aprueba: recién ahora se asigna el código y se crean la vivienda, las personas nuevas y la
 * familia. Quien ya está registrado con su DNI, o el admin marcó como «la misma», se vincula y se
 * actualiza con los datos de la solicitud (gana el último registro).
 *
 * Primero se lee y se revisa todo; después va **una sola escritura** (`db.batch`), que D1 aplica
 * entera o nada. D1 no tiene transacciones interactivas (`BEGIN … COMMIT`): el `batch` es su
 * transacción. Así, si algo falla, no queda nada a medias ni hay que borrar a mano.
 * Devuelve el id de la vivienda creada.
 */
export const approveSubmission = async (
  db: TDb,
  id: string,
  reviewerId: string,
  mergeUserIds: (string | null)[],
): Promise<string> => {
  const row = await findSubmissionRow(db, id);
  assertPending(row);
  const { payload } = row;
  assertNoRepeatedInPayload(payload);
  const matches = await findMatches(db, payload);

  /* Nadie puede estar ya en otra vivienda. */
  matches.forEach((match) => {
    if (match?.dwellingCode) {
      throw conflict(censusMemberTakenMessage(match.label, match.dwellingCode));
    }
  });
  const merges = resolveMerges(mergeUserIds, await candidatesOf(db, payload, matches));

  const planned: IPlannedMember[] = [];
  for (const [index, member] of payload.members.entries()) {
    planned.push(await planMember(db, member.person, matches[index] ?? null, merges[index] ?? null));
  }

  const { sequence, code } = await nextCodeOf(db, payload.dwelling.neighborhoodId);
  const dwellingId = newId();

  const statements: TStatement[] = [
    ...planned.flatMap((member) => member.statements),
    /*
      La carpeta de fotos pasa a la vivienda: en Drive el id no cambia al moverla. Se responsabiliza
      quien la llenó con sesión (alguien del equipo) y, si vino de afuera, quien la aprueba
      (Thony, 2026-12-13).
    */
    db.insert(dwellings).values({
      id: dwellingId,
      ...payload.dwelling,
      localSequence: sequence,
      photosFolderId: row.photosFolderId,
      registeredBy: row.submittedBy ?? reviewerId,
    }),
    ...familyStatements(db, dwellingId, payload, planned),
    db
      .update(censusSubmissions)
      .set({ status: ECensusSubmissionStatus.APPROVED, reviewedBy: reviewerId, reviewedAt: new Date(), dwellingId })
      .where(eq(censusSubmissions.id, id)),
    /* Con las dos llaves: une la historia de la solicitud con la de la vivienda. */
    db
      .insert(censusEvents)
      .values(
        censusEventValues({ type: ECensusEventType.APPROVED, userId: reviewerId, submissionId: id, dwellingId }),
      ),
  ];
  const [first, ...rest] = statements;
  await db.batch([first!, ...rest]);

  /* De `Pendientes/<id>` a «SR-0001 - Familia Pérez». Si falla, la vivienda ya está y las fotos se ven igual. */
  const { photosFolderId } = row;
  if (photosFolderId) {
    await tryDrive(async () => {
      await moveToRootAndRename(photosFolderId, dwellingFolderName(code, headLastNamesOf(payload)));
      const photos = await listFiles(photosFolderId);
      await db.update(dwellings).set({ photoCount: photos.length }).where(eq(dwellings.id, dwellingId));
    });
  }
  return dwellingId;
};

/**
 * Corrige las personas de una solicitud pendiente, antes de aprobarla (Thony, 2026-12-01). Solo
 * cambia lo guardado de la solicitud: usuarios y viviendas se tocan recién al aprobar. Cada persona
 * vive en el barrio de la vivienda, como en el formulario público.
 */
export const updateSubmissionMembers = async (
  db: TDb,
  id: string,
  members: TCensusMembersUpdateBody["members"],
): Promise<void> => {
  const row = await findSubmissionRow(db, id);
  assertPending(row);
  const { neighborhoodId } = row.payload.dwelling;
  const payload = {
    ...row.payload,
    members: members.map((member) => ({ ...member, person: { ...member.person, neighborhoodId } })),
    /* Lo validado por zod deja opcionales (`undefined`) que el tipo guardado escribe como `null`. */
  } as TPayload;
  await db
    .update(censusSubmissions)
    .set({ payload, headName: headNameOf(payload), memberCount: payload.members.length })
    .where(eq(censusSubmissions.id, id));
};

/**
 * Corrige la vivienda de una solicitud pendiente (Thony, 2026-12-01): el barrio, el mapa y lo
 * demás. Las personas se mudan con ella al barrio nuevo, como en el formulario público.
 */
export const updateSubmissionDwelling = async (
  db: TDb,
  id: string,
  dwelling: TCensusDwellingUpdateBody["dwelling"],
): Promise<void> => {
  const row = await findSubmissionRow(db, id);
  assertPending(row);
  const { neighborhoodId } = dwelling;
  const payload = {
    ...row.payload,
    dwelling,
    members: row.payload.members.map((member) => ({ ...member, person: { ...member.person, neighborhoodId } })),
  } as TPayload;
  await db.update(censusSubmissions).set({ payload, neighborhoodId }).where(eq(censusSubmissions.id, id));
};

const NO_PHOTOS_MESSAGE = "Elige al menos una foto.";

/** Agrega fotos a una solicitud pendiente (hasta 5 en total). La carpeta se crea con la primera. Devuelve todas. */
export const addSubmissionPhotos = async (db: TDb, id: string, files: File[]): Promise<IPhotoResource[]> => {
  const row = await findSubmissionRow(db, id);
  assertPending(row);
  if (files.length === 0) {
    throw badRequest(NO_PHOTOS_MESSAGE);
  }
  assertValidPhotos(files);
  return withDrive(async () => {
    const existing = row.photosFolderId ? await listFiles(row.photosFolderId) : [];
    assertValidPhotos(files, existing.length);
    let folderId = row.photosFolderId;
    if (!folderId) {
      folderId = await createPendingFolder(id);
      await db.update(censusSubmissions).set({ photosFolderId: folderId }).where(eq(censusSubmissions.id, id));
    }
    await uploadPhotos(folderId, files);
    return listFiles(folderId);
  });
};

/** Manda una foto de la solicitud pendiente a la papelera de Drive. Devuelve las que quedan. */
export const removeSubmissionPhoto = async (db: TDb, id: string, fileId: string): Promise<IPhotoResource[]> => {
  const row = await findSubmissionRow(db, id);
  assertPending(row);
  const folderId = row.photosFolderId;
  return withDrive(async () => {
    if (!folderId || !(await isFileInFolder(fileId, folderId))) {
      throw notFound(PHOTO_NOT_FOUND_MESSAGE);
    }
    await trashFile(fileId);
    return listFiles(folderId);
  });
};

export const rejectSubmission = async (db: TDb, id: string, reviewerId: string, reason: string): Promise<void> => {
  const row = await findSubmissionRow(db, id);
  assertPending(row);
  await db.batch([
    db
      .update(censusSubmissions)
      .set({
        status: ECensusSubmissionStatus.REJECTED,
        reviewedBy: reviewerId,
        reviewedAt: new Date(),
        rejectReason: reason,
        photosFolderId: null,
      })
      .where(eq(censusSubmissions.id, id)),
    db
      .insert(censusEvents)
      .values(
        censusEventValues({ type: ECensusEventType.REJECTED, userId: reviewerId, submissionId: id, note: reason }),
      ),
  ]);
  /* Rechazada, sus fotos no se usan: a la papelera de Drive (se pueden recuperar 30 días). */
  const { photosFolderId } = row;
  if (photosFolderId) {
    await tryDrive(() => trashFile(photosFolderId));
  }
};
