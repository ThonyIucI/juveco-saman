import type { createDb } from "@juveco/db";
import { censusSubmissions } from "@juveco/db/schema/census-submissions";
import { dwellings } from "@juveco/db/schema/dwellings";
import { families, familyMembers } from "@juveco/db/schema/families";
import { users } from "@juveco/db/schema/users";
import {
  CENSUS_MERGE_DUPLICATE_MESSAGE,
  CENSUS_MERGE_INVALID_MESSAGE,
  CENSUS_NOT_FOUND_MESSAGE,
  CENSUS_NOT_PENDING_MESSAGE,
  ECensusSubmissionStatus,
  type ICensusMemberCandidate,
  type ICensusMemberMatch,
  type ICensusSubmissionDetailResource,
  type ICensusSubmissionResource,
  type ICensusSubmitterLookup,
  censusMemberTakenMessage,
} from "@juveco/shared/census-submissions";
import { neighborhoodOf } from "@juveco/shared/neighborhoods";
import { fullName } from "@juveco/shared/people";
import type { IPhone } from "@juveco/shared/phones";
import { and, desc, eq } from "drizzle-orm";

import { completePersonRecord, findCandidates } from "./census-candidates";
import type { TCensusSubmissionBody } from "./census-submission-input";
import { nextCodeOf } from "./dwelling-codes";
import { addMembers } from "./dwelling-members";
import { dwellingCodeOf, findDwellingRow } from "./dwelling-resources";
import { badRequest, conflict, notFound } from "./errors";
import { newId } from "./ids";
import { createPersonRecord } from "./person-records";
import { findUserByDocument } from "./user-profiles";

type TDb = ReturnType<typeof createDb>;
type TSubmissionRow = typeof censusSubmissions.$inferSelect;
type TPayload = TSubmissionRow["payload"];

/* El jefe, o la primera persona si nadie lo es. */
const headNameOf = (payload: Pick<TPayload, "members">): string => {
  const head = payload.members.find((member) => member.isHead) ?? payload.members[0];
  return head ? fullName(head.person) : "";
};

const toResource = (row: TSubmissionRow): ICensusSubmissionResource => {
  const neighborhood = neighborhoodOf(row.neighborhoodId);
  return {
    id: row.id,
    status: row.status,
    neighborhood: { id: row.neighborhoodId, name: neighborhood?.name ?? row.neighborhoodId },
    headName: row.headName,
    memberCount: row.memberCount,
    submitterName: row.submitterName,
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
  const { captchaToken: _captchaToken, ...payload } = body;
  const id = newId();
  await db.insert(censusSubmissions).values({
    id,
    neighborhoodId: payload.dwelling.neighborhoodId,
    payload: payload as TPayload,
    headName: headNameOf(payload),
    memberCount: payload.members.length,
    submitterName: author.name,
    submitterCountryPrefix: author.phone?.countryPrefix ?? null,
    submitterPhone: author.phone?.number ?? null,
    submittedBy: author.userId,
    ipHash,
  });
  return id;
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

/** Las solicitudes, las pendientes primero y las más nuevas arriba. */
export const listSubmissions = async (db: TDb): Promise<ICensusSubmissionResource[]> => {
  const rows = await db.select().from(censusSubmissions).orderBy(desc(censusSubmissions.createdAt));
  const isPending = (row: TSubmissionRow) => row.status === ECensusSubmissionStatus.PENDING;
  return [...rows.filter(isPending), ...rows.filter((row) => !isPending(row))].map(toResource);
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

/* Parecidos sin DNI de quienes no coinciden por DNI (ítem 17 del plan). */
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
  const isPending = row.status === ECensusSubmissionStatus.PENDING;
  const matches = await findMatches(db, row.payload);
  return {
    ...toResource(row),
    payload: row.payload,
    matches,
    /* Ya revisada no hay nada que decidir: no se busca. */
    candidates: isPending ? await candidatesOf(db, row.payload, matches) : row.payload.members.map(() => []),
    submitterPhone:
      row.submitterCountryPrefix && row.submitterPhone
        ? { countryPrefix: row.submitterCountryPrefix, number: row.submitterPhone }
        : null,
    rejectReason: row.rejectReason,
    reviewedAt: row.reviewedAt ? row.reviewedAt.toISOString() : null,
    dwellingId: row.dwellingId,
  };
};

const assertPending = (row: TSubmissionRow) => {
  if (row.status !== ECensusSubmissionStatus.PENDING) {
    throw conflict(CENSUS_NOT_PENDING_MESSAGE);
  }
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

/**
 * Aprueba: recién ahora se asigna el código y se crean la vivienda, las personas nuevas y la
 * familia. Quien ya está registrado con su DNI se vincula (sus datos no se tocan). Quien el admin
 * marcó como «la misma» se vincula y se completa con los datos del censo. Si algo falla a mitad,
 * se deshace lo creado: no quedan personas ni viviendas sueltas.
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
  const matches = await findMatches(db, payload);

  /* Antes de crear nada: nadie puede estar ya en otra vivienda. */
  matches.forEach((match) => {
    if (match?.dwellingCode) {
      throw conflict(censusMemberTakenMessage(match.label, match.dwellingCode));
    }
  });
  const merges = resolveMerges(mergeUserIds, await candidatesOf(db, payload, matches));

  const createdUserIds: string[] = [];
  let dwellingId: string | null = null;
  try {
    const userIds: string[] = [];
    for (const [index, member] of payload.members.entries()) {
      const linkedId = matches[index]?.userId ?? merges[index]?.userId;
      if (linkedId) {
        userIds.push(linkedId);
        continue;
      }
      const created = await createPersonRecord(db, member.person);
      createdUserIds.push(created.id);
      userIds.push(created.id);
    }

    const { sequence } = await nextCodeOf(db, payload.dwelling.neighborhoodId);
    dwellingId = newId();
    await db.insert(dwellings).values({ id: dwellingId, ...payload.dwelling, localSequence: sequence });

    await addMembers(db, await findDwellingRow(db, dwellingId), {
      members: payload.members.map((member, index) => ({
        userId: userIds[index]!,
        isHead: member.isHead,
        relationship: member.relationship,
      })),
      contact: payload.contact,
    });

    /* Al final, cuando todo lo demás salió: completar no se puede deshacer como un alta. */
    for (const [index, merge] of merges.entries()) {
      if (merge) {
        await completePersonRecord(db, merge.userId, payload.members[index]!.person);
      }
    }

    await db
      .update(censusSubmissions)
      .set({ status: ECensusSubmissionStatus.APPROVED, reviewedBy: reviewerId, reviewedAt: new Date(), dwellingId })
      .where(eq(censusSubmissions.id, id));
    return dwellingId;
  } catch (error) {
    /* Se deshace en orden inverso: primero la vivienda (sus familias caen en cascada), luego las personas. */
    if (dwellingId) {
      await db.delete(families).where(eq(families.dwellingId, dwellingId));
      await db.delete(dwellings).where(eq(dwellings.id, dwellingId));
    }
    for (const userId of createdUserIds) {
      await db.delete(users).where(eq(users.id, userId));
    }
    throw error;
  }
};

export const rejectSubmission = async (db: TDb, id: string, reviewerId: string, reason: string): Promise<void> => {
  const row = await findSubmissionRow(db, id);
  assertPending(row);
  await db
    .update(censusSubmissions)
    .set({ status: ECensusSubmissionStatus.REJECTED, reviewedBy: reviewerId, reviewedAt: new Date(), rejectReason: reason })
    .where(eq(censusSubmissions.id, id));
};
