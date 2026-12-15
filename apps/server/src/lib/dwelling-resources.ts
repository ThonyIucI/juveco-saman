import type { createDb } from "@juveco/db";
import { censusSubmissions } from "@juveco/db/schema/census-submissions";
import { dwellings } from "@juveco/db/schema/dwellings";
import { families, familyMembers } from "@juveco/db/schema/families";
import { userConditions, userProfiles } from "@juveco/db/schema/user-profiles";
import { users } from "@juveco/db/schema/users";
import type { ICensusEventResource } from "@juveco/shared/census-events";
import {
  type ICompleteness,
  type ICompletenessFamily,
  type TCompletenessPerson,
  completenessOf,
} from "@juveco/shared/completeness";
import { ageOn, todayInLima } from "@juveco/shared/dates";
import {
  EMPTY_AGE_COUNTS,
  type IDwellingAgeCounts,
  type IDwellingDetailResource,
  type IDwellingResource,
  type IDwellingSubmitter,
  ageCountKeyOf,
  ageGroupOf,
  formatDwellingCode,
} from "@juveco/shared/dwellings";
import {
  EFamilyRelationship,
  type IFamilyContact,
  type IFamilyMemberResource,
  type IFamilyResource,
  familyNameOf as familyLabelOf,
  relationshipRankOf,
} from "@juveco/shared/families";
import { type INeighborhood, neighborhoodOf } from "@juveco/shared/neighborhoods";
import { fullName, shortName } from "@juveco/shared/people";
import {
  type EDisabilityType,
  type EGender,
  type EPersonalDamage,
  EUserCondition,
} from "@juveco/shared/user-profiles";
import { asc, eq, isNotNull } from "drizzle-orm";

import { loadDwellingHistories } from "./census-events";
import { notFound } from "./errors";
import { toPhoneResource } from "./phone-input";

type TDb = ReturnType<typeof createDb>;
type TDwellingRow = typeof dwellings.$inferSelect;
type TFamilyRow = typeof families.$inferSelect;
type TUserRow = typeof users.$inferSelect;

const groupBy = <TItem>(items: TItem[], keyOf: (item: TItem) => string): Map<string, TItem[]> => {
  const groups = new Map<string, TItem[]>();
  for (const item of items) {
    const key = keyOf(item);
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  return groups;
};

export const DWELLING_NOT_FOUND = "No encontramos esa vivienda.";

/* Los barrios son fijos y la llave foránea lo garantiza: un ID desconocido es un error nuestro. */
const neighborhoodOfDwelling = (row: TDwellingRow): INeighborhood => {
  const neighborhood = neighborhoodOf(row.neighborhoodId);
  if (!neighborhood) {
    throw new Error(`Barrio desconocido en la vivienda ${row.id}.`);
  }
  return neighborhood;
};

export const dwellingCodeOf = (row: TDwellingRow): string =>
  formatDwellingCode(neighborhoodOfDwelling(row).prefix, row.localSequence);

interface IMemberRow {
  dwellingId: string;
  family: TFamilyRow;
  memberId: string;
  relationship: EFamilyRelationship;
  user: TUserRow;
  birthDate: string | null;
  documentNumber: string | null;
  gender: EGender | null;
  personalDamage: EPersonalDamage | null;
  gestationMonths: number | null;
  disabilityType: EDisabilityType | null;
  disabilityOther: string | null;
  chronicIllness: string | null;
  conditionNote: string | null;
}

/* Todos los integrantes (de una vivienda, o de todas si no se pasa `dwellingId`). */
const selectMemberRows = async (db: TDb, dwellingId?: string): Promise<IMemberRow[]> => {
  const query = db
    .select({
      family: families,
      memberId: familyMembers.id,
      relationship: familyMembers.relationship,
      user: users,
      birthDate: userProfiles.birthDate,
      documentNumber: userProfiles.documentNumber,
      gender: userProfiles.gender,
      personalDamage: userProfiles.personalDamage,
      gestationMonths: userProfiles.gestationMonths,
      disabilityType: userProfiles.disabilityType,
      disabilityOther: userProfiles.disabilityOther,
      chronicIllness: userProfiles.chronicIllness,
      conditionNote: userProfiles.conditionNote,
    })
    .from(familyMembers)
    .innerJoin(families, eq(families.id, familyMembers.familyId))
    .innerJoin(users, eq(users.id, familyMembers.userId))
    .leftJoin(userProfiles, eq(userProfiles.userId, users.id));
  const rows = await (dwellingId ? query.where(eq(families.dwellingId, dwellingId)) : query);
  return rows.map((row) => ({ ...row, dwellingId: row.family.dwellingId }));
};

/* El jefe primero; luego por jerarquía (abuelos, padres, pareja, hermanos, hijos…) y por nombre. */
const compareMembers = (first: IMemberRow, second: IMemberRow): number =>
  relationshipRankOf(first.relationship) - relationshipRankOf(second.relationship) ||
  fullName(first.user).localeCompare(fullName(second.user), "es");

/* Las condiciones de los integrantes (de una vivienda, o de todas si no se pasa `dwellingId`). */
const loadConditions = async (db: TDb, dwellingId?: string): Promise<Map<string, EUserCondition[]>> => {
  const query = db
    .select({ userId: userConditions.userId, condition: userConditions.condition })
    .from(userConditions)
    .innerJoin(familyMembers, eq(familyMembers.userId, userConditions.userId))
    .innerJoin(families, eq(families.id, familyMembers.familyId));
  const rows = await (dwellingId ? query.where(eq(families.dwellingId, dwellingId)) : query);
  const byUser = new Map<string, EUserCondition[]>();
  for (const { userId, condition } of rows) {
    byUser.set(userId, [...(byUser.get(userId) ?? []), condition]);
  }
  return byUser;
};

const toContact = (family: TFamilyRow): IFamilyContact | null => {
  const phone = toPhoneResource({ countryPrefix: family.contactCountryPrefix, phone: family.contactPhone });
  return family.contactName && phone ? { name: family.contactName, phone } : null;
};

const toMemberResource = (
  row: IMemberRow,
  conditions: Map<string, EUserCondition[]>,
  today: string,
): IFamilyMemberResource => ({
  id: row.memberId,
  userId: row.user.id,
  firstName: row.user.firstName,
  paternalLastName: row.user.paternalLastName,
  maternalLastName: row.user.maternalLastName,
  relationship: row.relationship,
  neighborhood: neighborhoodOf(row.user.neighborhoodId),
  phone: toPhoneResource(row.user),
  documentNumber: row.documentNumber,
  gender: row.gender,
  birthDate: row.birthDate,
  age: row.birthDate ? ageOn(row.birthDate, today) : null,
  conditions: [...(conditions.get(row.user.id) ?? [])].sort(),
  personalDamage: row.personalDamage,
  gestationMonths: row.gestationMonths,
  disabilityType: row.disabilityType,
  disabilityOther: row.disabilityOther,
  chronicIllness: row.chronicIllness,
  conditionNote: row.conditionNote,
});

/** Lo que dice la lista de una vivienda, sacado de sus familias: lo que se ve y lo que se filtra. */
type TDwellingSummary = Pick<
  IDwellingResource,
  | "familyCount"
  | "memberCount"
  | "headNames"
  | "headShortNames"
  | "memberNames"
  | "conditions"
  | "ageGroups"
  | "familyName"
  | "pregnantCount"
  | "ageCounts"
>;

/*
  De la vivienda, no de cada familia (Thony, 2026-12-14): viven en la misma casa y contactar a uno es
  contactar a todos. Algún integrante con celular, algún contacto alternativo o quien llenó la ficha.
*/
const isDwellingReachable = (rows: IMemberRow[], submitter: IDwellingSubmitter | null): boolean =>
  rows.some((row) => toPhoneResource(row.user) !== null || toContact(row.family) !== null) ||
  submitter?.phone != null;

const unique = <TItem>(items: TItem[]): TItem[] => [...new Set(items)];

/* «Farias Urbina»: los apellidos del jefe(a) de la familia más antigua. */
const familyNameOf = (rows: IMemberRow[]): string | null => {
  const head = rows
    .filter((row) => row.relationship === EFamilyRelationship.HEAD)
    .sort((first, second) => first.family.createdAt.getTime() - second.family.createdAt.getTime())[0];
  if (!head) {
    return null;
  }
  return [head.user.paternalLastName, head.user.maternalLastName].filter(Boolean).join(" ") || null;
};

const countAges = (rows: IMemberRow[], today: string): IDwellingAgeCounts =>
  rows.reduce<IDwellingAgeCounts>((counts, row) => {
    const key = ageCountKeyOf(row.birthDate ? ageOn(row.birthDate, today) : null);
    return { ...counts, [key]: counts[key] + 1 };
  }, EMPTY_AGE_COUNTS);

/* Los jefes de hogar por nombre completo: el mismo orden para el nombre largo y el corto. */
const headsOf = (rows: IMemberRow[]): IMemberRow[] =>
  rows
    .filter((row) => row.relationship === EFamilyRelationship.HEAD)
    .sort((first, second) => fullName(first.user).localeCompare(fullName(second.user), "es"));

const summarize = (rows: IMemberRow[], conditions: Map<string, EUserCondition[]>, today: string): TDwellingSummary => ({
  familyName: familyNameOf(rows),
  pregnantCount: rows.filter((row) => conditions.get(row.user.id)?.includes(EUserCondition.PREGNANT)).length,
  ageCounts: countAges(rows, today),
  familyCount: new Set(rows.map((row) => row.family.id)).size,
  memberCount: rows.length,
  headNames: headsOf(rows).map((row) => fullName(row.user)),
  headShortNames: headsOf(rows).map((row) => shortName(row.user)),
  memberNames: rows.map((row) => fullName(row.user)),
  conditions: unique(rows.flatMap((row) => conditions.get(row.user.id) ?? [])).sort(),
  ageGroups: unique(
    rows.flatMap((row) => {
      const group = row.birthDate ? ageGroupOf(ageOn(row.birthDate, today)) : null;
      return group ? [group] : [];
    }),
  ),
});

const toCompletenessPerson = (row: IMemberRow, conditions: Map<string, EUserCondition[]>): TCompletenessPerson => ({
  firstName: row.user.firstName,
  paternalLastName: row.user.paternalLastName,
  maternalLastName: row.user.maternalLastName,
  documentNumber: row.documentNumber,
  birthDate: row.birthDate,
  gender: row.gender,
  conditions: conditions.get(row.user.id) ?? [],
  gestationMonths: row.gestationMonths,
  disabilityType: row.disabilityType,
  disabilityOther: row.disabilityOther,
  chronicIllness: row.chronicIllness,
});

/* Las familias con integrantes, de la más antigua a la más nueva, como las revisa el avance. */
const toCompletenessFamilies = (
  rows: IMemberRow[],
  conditions: Map<string, EUserCondition[]>,
): ICompletenessFamily[] =>
  [...groupBy(rows, (row) => row.family.id).values()]
    .sort((first, second) => first[0]!.family.createdAt.getTime() - second[0]!.family.createdAt.getTime())
    .map((familyRows) => {
      const head = familyRows.find((row) => row.relationship === EFamilyRelationship.HEAD);
      return {
        name: familyLabelOf(head?.user),
        hasHead: head !== undefined,
        hasLivelihood: familyRows[0]!.family.livelihoods.length > 0,
        members: [...familyRows].sort(compareMembers).map((row) => toCompletenessPerson(row, conditions)),
      };
    });

const completenessOfDwelling = (
  row: TDwellingRow,
  rows: IMemberRow[],
  conditions: Map<string, EUserCondition[]>,
  hasContact: boolean,
): ICompleteness =>
  completenessOf({
    dwelling: row,
    hasPhotos: row.photoCount > 0,
    hasContact,
    families: toCompletenessFamilies(rows, conditions),
  });

/** La vivienda con quien se responsabiliza por ella, su historia y quien llenó su encuesta. */
type TDwellingListRow = TDwellingRow & {
  registeredByName: string | null;
  history: ICensusEventResource[];
  submitter: IDwellingSubmitter | null;
};

/*
  Quien llenó la encuesta de cada vivienda (o de una, con `id`); si hubiera varias aprobadas, la
  última. Cuenta como contacto de la vivienda (Thony, 2026-12-14).
*/
const loadSubmitters = async (db: TDb, id?: string): Promise<Map<string, IDwellingSubmitter>> => {
  const rows = await db
    .select({
      dwellingId: censusSubmissions.dwellingId,
      name: censusSubmissions.submitterName,
      countryPrefix: censusSubmissions.submitterCountryPrefix,
      phone: censusSubmissions.submitterPhone,
    })
    .from(censusSubmissions)
    .where(id ? eq(censusSubmissions.dwellingId, id) : isNotNull(censusSubmissions.dwellingId))
    .orderBy(asc(censusSubmissions.reviewedAt));
  /* En orden de revisión: la última aprobada pisa a las anteriores. */
  return new Map(
    rows.flatMap((row): [string, IDwellingSubmitter][] =>
      row.dwellingId ? [[row.dwellingId, { name: row.name, phone: toPhoneResource(row) }]] : [],
    ),
  );
};

/* Las viviendas (o una, con `id`) con quien la registró o aprobó, su historia y quien la llenó: tres lecturas en total. */
const selectDwellingRows = async (db: TDb, id?: string): Promise<TDwellingListRow[]> => {
  const query = db
    .select({ dwelling: dwellings, registrar: users })
    .from(dwellings)
    .leftJoin(users, eq(users.id, dwellings.registeredBy));
  const [rows, histories, submitters] = await Promise.all([
    id ? query.where(eq(dwellings.id, id)) : query,
    loadDwellingHistories(db, id),
    loadSubmitters(db, id),
  ]);
  return rows.map(({ dwelling, registrar }) => ({
    ...dwelling,
    registeredByName: registrar ? fullName(registrar) : null,
    history: histories.get(dwelling.id) ?? [],
    submitter: submitters.get(dwelling.id) ?? null,
  }));
};

/* La fila de la vivienda con lo que se saca de sus integrantes: el resumen y el avance. */
const toDwellingResource = (
  row: TDwellingListRow,
  memberRows: IMemberRow[],
  conditions: Map<string, EUserCondition[]>,
  today: string,
): IDwellingResource => {
  const hasContact = isDwellingReachable(memberRows, row.submitter);
  return {
    id: row.id,
    code: dwellingCodeOf(row),
    neighborhood: neighborhoodOfDwelling(row),
    meterNumber: row.meterNumber,
    hasElectricity: row.hasElectricity,
    waterSource: row.waterSource,
    waterSourceOther: row.waterSourceOther,
    address: row.address,
    latitude: row.latitude,
    longitude: row.longitude,
    status: row.status,
    wallMaterial: row.wallMaterial,
    wallMaterialOther: row.wallMaterialOther,
    roofMaterial: row.roofMaterial,
    roofMaterialOther: row.roofMaterialOther,
    floorMaterial: row.floorMaterial,
    floorMaterialOther: row.floorMaterialOther,
    isOwned: row.isOwned,
    note: row.note,
    photoCount: row.photoCount,
    registeredByName: row.registeredByName,
    history: row.history,
    createdAt: row.createdAt.toISOString(),
    completeness: completenessOfDwelling(row, memberRows, conditions, hasContact),
    hasContact,
    ...summarize(memberRows, conditions, today),
  };
};

export const findDwellingRow = async (db: TDb, id: string): Promise<TDwellingRow> => {
  const row = await db.select().from(dwellings).where(eq(dwellings.id, id)).get();
  if (!row) {
    throw notFound(DWELLING_NOT_FOUND);
  }
  return row;
};

/** Todas las viviendas con su resumen (familias, personas, jefes), de la más nueva a la más vieja. */
export const listDwellings = async (db: TDb): Promise<IDwellingResource[]> => {
  const [rows, memberRows, conditions] = await Promise.all([
    selectDwellingRows(db),
    selectMemberRows(db),
    loadConditions(db),
  ]);
  const today = todayInLima();
  const membersByDwelling = groupBy(memberRows, (row) => row.dwellingId);
  return rows
    .map((row) => toDwellingResource(row, membersByDwelling.get(row.id) ?? [], conditions, today))
    .sort((first, second) => second.createdAt.localeCompare(first.createdAt));
};

/* Arma el detalle con lo ya leído: `familyRows` en orden de creación y los integrantes de esta vivienda. */
const toDwellingDetail = (
  row: TDwellingListRow,
  familyRows: TFamilyRow[],
  memberRows: IMemberRow[],
  conditions: Map<string, EUserCondition[]>,
  today: string,
): IDwellingDetailResource => {
  const membersByFamily = groupBy(memberRows, (member) => member.family.id);
  const familyResources: IFamilyResource[] = familyRows.map((family) => ({
    id: family.id,
    dwellingId: family.dwellingId,
    createdAt: family.createdAt.toISOString(),
    contact: toContact(family),
    livelihoods: family.livelihoods,
    activityType: family.activityType,
    members: (membersByFamily.get(family.id) ?? [])
      .sort(compareMembers)
      .map((member) => toMemberResource(member, conditions, today)),
  }));
  return {
    ...toDwellingResource(row, memberRows, conditions, today),
    families: familyResources,
    submitter: row.submitter,
  };
};

/** Una vivienda con sus familias (cada una con el jefe primero) y quien llenó su encuesta. */
export const findDwellingDetail = async (db: TDb, id: string): Promise<IDwellingDetailResource> => {
  const [row] = await selectDwellingRows(db, id);
  if (!row) {
    throw notFound(DWELLING_NOT_FOUND);
  }
  const [familyRows, memberRows, conditions] = await Promise.all([
    db.select().from(families).where(eq(families.dwellingId, id)).orderBy(families.createdAt),
    selectMemberRows(db, id),
    loadConditions(db, id),
  ]);
  return toDwellingDetail(row, familyRows, memberRows, conditions, todayInLima());
};

/**
 * El padrón completo para el Excel: todas las viviendas con sus familias e integrantes, por
 * código. Cuatro lecturas en total, no una por vivienda.
 */
export const listDwellingsForExport = async (db: TDb): Promise<IDwellingDetailResource[]> => {
  const [rows, familyRows, memberRows, conditions] = await Promise.all([
    selectDwellingRows(db),
    db.select().from(families).orderBy(families.createdAt),
    selectMemberRows(db),
    loadConditions(db),
  ]);
  const today = todayInLima();
  const familiesByDwelling = groupBy(familyRows, (family) => family.dwellingId);
  const membersByDwelling = groupBy(memberRows, (member) => member.dwellingId);
  return rows
    .map((row) =>
      toDwellingDetail(row, familiesByDwelling.get(row.id) ?? [], membersByDwelling.get(row.id) ?? [], conditions, today),
    )
    .sort((first, second) => first.code.localeCompare(second.code, "es"));
};
