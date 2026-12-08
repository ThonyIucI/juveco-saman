import type { createDb } from "@juveco/db";
import { userProfiles } from "@juveco/db/schema/user-profiles";
import { users } from "@juveco/db/schema/users";
import { CENSUS_CANDIDATES_MAX, type ICensusMemberCandidate } from "@juveco/shared/census-submissions";
import { fullName } from "@juveco/shared/people";
import { type IPhone, formatInternationalPhone } from "@juveco/shared/phones";
import type { IUserProfile } from "@juveco/shared/user-profiles";
import { and, eq, inArray, isNotNull, isNull } from "drizzle-orm";

import type { TPersonBody } from "./person-input";

type TDb = ReturnType<typeof createDb>;
type TUserRow = typeof users.$inferSelect;

/**
 * Parecidos (ítem 17 del plan): personas ya registradas que pueden ser alguien de la solicitud
 * aunque se hayan escrito con menos datos («Marcos Garrido» ↔ «Marcos Edmundo Garrido Yarlequé»).
 * Nunca se unen solas: solo se proponen y el admin decide.
 *
 * Desde 2026-11-30 también cuenta el **mismo celular**, tenga DNI o no y aunque el nombre no encaje:
 * el celular es único, así que sin esta opción la solicitud no se podía aprobar (Thony).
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
  details?: { documentNumber: string | null } | null;
}

/** Una persona registrada con su DNI (o `null`). */
interface ICandidateRow {
  user: TUserRow;
  documentNumber: string | null;
}

const documentOf = (person: ICandidatePerson): string | null => person.details?.documentNumber ?? null;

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

/* Las dos tienen DNI y es distinto: por nombre no se propone (por celular sí, lo decide el admin). */
const hasOtherDocument = (person: ICandidatePerson, row: ICandidateRow): boolean => {
  const documentNumber = documentOf(person);
  return documentNumber !== null && row.documentNumber !== null && row.documentNumber !== documentNumber;
};

const isCandidate = (person: ICandidatePerson, row: ICandidateRow): boolean =>
  isSamePhone(person, row.user) || (isCompatible(person, row.user) && !hasOtherDocument(person, row));

const selectCandidateRows = (db: TDb) =>
  db
    .select({ user: users, documentNumber: userProfiles.documentNumber })
    .from(users)
    .leftJoin(userProfiles, eq(userProfiles.userId, users.id));

/*
  Por nombre: las registradas con apellido paterno; sin DNI, salvo que alguien de la solicitud
  tampoco lo traiga (entonces cualquiera puede ser). Se filtra en el código y no en SQL porque
  SQLite no compara sin tildes. Por celular: las que tienen alguno de los números de la solicitud.
*/
const loadCandidateRows = async (db: TDb, people: ICandidatePerson[]): Promise<ICandidateRow[]> => {
  const isAnyWithoutDocument = people.some((person) => documentOf(person) === null);
  const byName = await selectCandidateRows(db).where(
    isAnyWithoutDocument
      ? isNotNull(users.paternalLastName)
      : and(isNotNull(users.paternalLastName), isNull(userProfiles.documentNumber)),
  );
  const phoneNumbers = people.flatMap((person) => (person.phone ? [person.phone.number] : []));
  const byPhone = phoneNumbers.length > 0 ? await selectCandidateRows(db).where(inArray(users.phone, phoneNumbers)) : [];
  const byId = new Map([...byName, ...byPhone].map((row) => [row.user.id, row]));
  return [...byId.values()];
};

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
  const searched = people.filter((_, index) => !skip[index]);
  const rows = (await loadCandidateRows(db, searched)).filter((row) => !linkedUserIds.has(row.user.id));

  return Promise.all(
    people.map(async (person, index) => {
      if (skip[index]) {
        return [];
      }
      const found = rows
        .filter((row) => isCandidate(person, row))
        .sort((first, second) => Number(isSamePhone(person, second.user)) - Number(isSamePhone(person, first.user)))
        .slice(0, CENSUS_CANDIDATES_MAX);
      return Promise.all(
        found.map(async ({ user, documentNumber }): Promise<ICensusMemberCandidate> => ({
          userId: user.id,
          label: fullName(user),
          phone: user.countryPrefix && user.phone ? formatInternationalPhone(user.countryPrefix, user.phone) : null,
          documentNumber,
          isSamePhone: isSamePhone(person, user),
          dwellingCode: await dwellingCodeOfUser(user.id),
        })),
      );
    }),
  );
};

/**
 * Vincular a alguien ya registrado (por DNI o porque el admin dijo «es la misma»): **gana lo del
 * último registro** (Thony, 2026-11-30). Cada dato que trae la solicitud pisa al guardado; lo que
 * no trae se conserva. Las condiciones son las de la solicitud: si ya no tiene una, se quita.
 * Es el mismo id: bingos, pagos y equipos siguen con ella.
 */
export const mergedPersonBody = (
  current: TUserRow,
  profile: IUserProfile,
  person: TPersonBody,
): Partial<TPersonBody> => {
  const details = person.details;
  return {
    firstName: person.firstName,
    paternalLastName: person.paternalLastName ?? current.paternalLastName,
    maternalLastName: person.maternalLastName ?? current.maternalLastName,
    neighborhoodId: person.neighborhoodId ?? current.neighborhoodId,
    ...(person.phone && { phone: person.phone }),
    ...(person.whatsappUsername && { whatsappUsername: person.whatsappUsername }),
    ...(person.note && { note: person.note }),
    details: {
      documentNumber: details?.documentNumber ?? profile.documentNumber,
      birthDate: details?.birthDate ?? profile.birthDate,
      gender: details?.gender ?? profile.gender,
      conditions: details ? details.conditions : profile.conditions,
      conditionNote: details ? details.conditionNote : profile.conditionNote,
      /* La ficha (daño y datos de cada condición) es de la solicitud, como las condiciones. */
      personalDamage: details ? details.personalDamage : profile.personalDamage,
      gestationMonths: details ? details.gestationMonths : profile.gestationMonths,
      disabilityType: details ? details.disabilityType : profile.disabilityType,
      disabilityOther: details ? details.disabilityOther : profile.disabilityOther,
      chronicIllness: details ? details.chronicIllness : profile.chronicIllness,
    },
  };
};
