import type { createDb } from "@juveco/db";
import { userProfiles } from "@juveco/db/schema/user-profiles";
import { users } from "@juveco/db/schema/users";
import {
  CENSUS_CANDIDATES_MAX,
  CENSUS_MERGE_INVALID_MESSAGE,
  type ICensusMemberCandidate,
} from "@juveco/shared/census-submissions";
import { fullName } from "@juveco/shared/people";
import { type IPhone, formatInternationalPhone } from "@juveco/shared/phones";
import { and, eq, isNotNull, isNull } from "drizzle-orm";

import { badRequest } from "./errors";
import type { TPersonBody } from "./person-input";
import { updatePersonRecord } from "./person-records";
import { loadUserProfile } from "./user-profiles";

type TDb = ReturnType<typeof createDb>;
type TUserRow = typeof users.$inferSelect;

/**
 * Parecidos sin DNI (ítem 17 del plan): personas ya registradas que pueden ser alguien de la
 * solicitud aunque se hayan escrito con menos datos («Marcos Garrido» ↔ «Marcos Edmundo Garrido
 * Yarlequé»). Nunca se unen solas: solo se proponen y el admin decide.
 */

/* Sin mayúsculas, tildes ni espacios de más: «  Yarlequé » = «yarleque». */
const normalize = (value: string | null | undefined): string =>
  (value ?? "")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ");

const firstWordOf = (value: string): string => normalize(value).split(" ")[0] ?? "";

interface ICandidatePerson {
  firstName: string;
  paternalLastName: string | null;
  maternalLastName: string | null;
  phone: IPhone | null;
}

/*
  Encaja si el primer nombre y el apellido paterno coinciden, y el materno también cuando la
  persona registrada lo tiene. Lo que le falte a la registrada no cuenta en contra.
*/
const isCompatible = (person: ICandidatePerson, row: TUserRow): boolean => {
  const paternal = normalize(person.paternalLastName);
  if (!paternal || firstWordOf(person.firstName) !== firstWordOf(row.firstName)) {
    return false;
  }
  if (normalize(row.paternalLastName) !== paternal) {
    return false;
  }
  return row.maternalLastName === null || normalize(row.maternalLastName) === normalize(person.maternalLastName);
};

const isSamePhone = (person: ICandidatePerson, row: TUserRow): boolean =>
  person.phone !== null && row.countryPrefix === person.phone.countryPrefix && row.phone === person.phone.number;

/*
  Las personas registradas sin DNI y con apellido paterno: las únicas que pueden ser un parecido.
  Se filtra en el código y no en SQL porque SQLite no compara sin tildes. Son pocas centenas.
*/
const loadPeopleWithoutDocument = (db: TDb): Promise<TUserRow[]> =>
  db
    .select({ user: users })
    .from(users)
    .leftJoin(userProfiles, eq(userProfiles.userId, users.id))
    .where(and(isNotNull(users.paternalLastName), isNull(userProfiles.documentNumber)))
    .then((rows) => rows.map((row) => row.user));

/**
 * Por cada persona de la solicitud, sus parecidos (los de mismo celular primero). Las que ya
 * coinciden por DNI (`skip`) no buscan; y una persona ya vinculada por DNI no se propone.
 */
export const findCandidates = async (
  db: TDb,
  people: ICandidatePerson[],
  skip: boolean[],
  linkedUserIds: Set<string>,
  dwellingCodeOfUser: (userId: string) => Promise<string | null>,
): Promise<ICensusMemberCandidate[][]> => {
  if (skip.every(Boolean)) {
    return people.map(() => []);
  }
  const rows = (await loadPeopleWithoutDocument(db)).filter((row) => !linkedUserIds.has(row.id));

  return Promise.all(
    people.map(async (person, index) => {
      if (skip[index]) {
        return [];
      }
      const found = rows
        .filter((row) => isCompatible(person, row))
        .sort((first, second) => Number(isSamePhone(person, second)) - Number(isSamePhone(person, first)))
        .slice(0, CENSUS_CANDIDATES_MAX);
      return Promise.all(
        found.map(async (row): Promise<ICensusMemberCandidate> => ({
          userId: row.id,
          label: fullName(row),
          phone: row.countryPrefix && row.phone ? formatInternationalPhone(row.countryPrefix, row.phone) : null,
          isSamePhone: isSamePhone(person, row),
          dwellingCode: await dwellingCodeOfUser(row.id),
        })),
      );
    }),
  );
};

/**
 * «Es la misma: actualizar». Los datos oficiales del censo (nombres, apellidos, DNI, fecha,
 * género) pisan los parciales; lo que solo tenía la registrada se conserva (celular, usuario de
 * WhatsApp, nota, condiciones). Es el mismo id: bingos, pagos y equipos siguen con ella.
 */
export const completePersonRecord = async (db: TDb, userId: string, person: TPersonBody): Promise<void> => {
  const current = await db.select().from(users).where(eq(users.id, userId)).get();
  if (!current) {
    throw badRequest(CENSUS_MERGE_INVALID_MESSAGE);
  }
  const profile = await loadUserProfile(db, userId);
  const details = person.details;

  await updatePersonRecord(db, current, {
    firstName: person.firstName,
    paternalLastName: person.paternalLastName ?? current.paternalLastName,
    maternalLastName: person.maternalLastName ?? current.maternalLastName,
    neighborhoodId: person.neighborhoodId ?? current.neighborhoodId,
    ...(current.phone === null && person.phone && { phone: person.phone }),
    ...(current.whatsappUsername === null && person.whatsappUsername && { whatsappUsername: person.whatsappUsername }),
    details: {
      documentNumber: details?.documentNumber ?? profile.documentNumber,
      birthDate: details?.birthDate ?? profile.birthDate,
      gender: details?.gender ?? profile.gender,
      conditionNote: details?.conditionNote ?? profile.conditionNote,
      conditions: [...new Set([...profile.conditions, ...(details?.conditions ?? [])])],
    },
  });
};
