import {
  DEFAULT_DWELLING_STATUS,
  DWELLING_ADDRESS_LENGTH_MESSAGE,
  DWELLING_ADDRESS_MAX_LENGTH,
  DWELLING_COORDINATES_PAIR_MESSAGE,
  DWELLING_FLOOR_MATERIAL_OTHER_REQUIRED_MESSAGE,
  DWELLING_LATITUDE_INVALID_MESSAGE,
  DWELLING_LATITUDE_RANGE,
  DWELLING_LONGITUDE_INVALID_MESSAGE,
  DWELLING_LONGITUDE_RANGE,
  DWELLING_MATERIAL_INVALID_MESSAGE,
  DWELLING_METER_LENGTH_MESSAGE,
  DWELLING_METER_MAX_LENGTH,
  DWELLING_METER_SHORT_MESSAGE,
  isMeterNumberTooShort,
  DWELLING_NEIGHBORHOOD_REQUIRED_MESSAGE,
  DWELLING_ROOF_MATERIAL_OTHER_REQUIRED_MESSAGE,
  DWELLING_STATUS_INVALID_MESSAGE,
  DWELLING_TEXT_LENGTH_MESSAGE,
  DWELLING_TEXT_MAX_LENGTH,
  DWELLING_WALL_MATERIAL_OTHER_LENGTH_MESSAGE,
  DWELLING_WALL_MATERIAL_OTHER_MAX_LENGTH,
  DWELLING_WALL_MATERIAL_OTHER_REQUIRED_MESSAGE,
  EDwellingStatus,
  EFloorMaterial,
  ERoofMaterial,
  EWallMaterial,
  EWaterSource,
  DWELLING_WATER_SOURCE_INVALID_MESSAGE,
  DWELLING_WATER_SOURCE_OTHER_REQUIRED_MESSAGE,
} from "@juveco/shared/dwellings";
import {
  EFamilyRelationship,
  ELivelihood,
  FAMILY_ACTIVITY_LENGTH_MESSAGE,
  FAMILY_ACTIVITY_OTHER_REQUIRED_MESSAGE,
  isActivityTypeRequired,
  FAMILY_ACTIVITY_MAX_LENGTH,
  FAMILY_CONTACT_NAME_LENGTH_MESSAGE,
  FAMILY_CONTACT_NAME_MAX_LENGTH,
  FAMILY_CONTACT_NAME_REQUIRED_MESSAGE,
  FAMILY_CONTACT_PHONE_REQUIRED_MESSAGE,
  FAMILY_LIVELIHOOD_INVALID_MESSAGE,
  FAMILY_LIVELIHOOD_REQUIRED_MESSAGE,
  FAMILY_MEMBER_REQUIRED_MESSAGE,
  FAMILY_RELATIONSHIP_INVALID_MESSAGE,
  MEMBERS_BATCH_DUPLICATE_MESSAGE,
  MEMBERS_BATCH_EMPTY_MESSAGE,
  MEMBERS_BATCH_MAX,
  MEMBERS_BATCH_ONE_HEAD_MESSAGE,
  MEMBERS_BATCH_TOO_MANY_MESSAGE,
} from "@juveco/shared/families";
import {
  ECensusEventType,
  FOLLOW_UP_BATCH_MAX,
  FOLLOW_UP_EMPTY_MESSAGE,
  FOLLOW_UP_TOO_MANY_MESSAGE,
  FOLLOW_UP_TYPE_INVALID_MESSAGE,
} from "@juveco/shared/census-events";
import { NEIGHBORHOOD_INVALID_MESSAGE, isKnownNeighborhood } from "@juveco/shared/neighborhoods";
import { z } from "zod";

import { personSchema } from "./person-input";
import { phoneSchema } from "./phone-input";

/** Validación de viviendas, familias e integrantes. Los textos vacíos se guardan como `null`. */

const emptyToNull = (value: string) => (value === "" ? null : value);

/* Los ids son de `newId()`: con 64 sobra. */
const DWELLING_ID_MAX_LENGTH = 64;

const optionalText = (maxLength: number, message: string) =>
  z.string(message).trim().max(maxLength, message).transform(emptyToNull).nullable();

export const neighborhoodRequiredSchema = z
  .string(DWELLING_NEIGHBORHOOD_REQUIRED_MESSAGE)
  .refine(isKnownNeighborhood, NEIGHBORHOOD_INVALID_MESSAGE);

const dwellingInputShape = {
  meterNumber: optionalText(DWELLING_METER_MAX_LENGTH, DWELLING_METER_LENGTH_MESSAGE).refine(
    (value) => value === null || !isMeterNumberTooShort(value),
    DWELLING_METER_SHORT_MESSAGE,
  ),
  /* Luz y agua: nuevos (Thony, 2026-12-08). Las solicitudes viejas no los traen. */
  hasElectricity: z.boolean().default(true),
  waterSource: z.enum(EWaterSource, DWELLING_WATER_SOURCE_INVALID_MESSAGE).nullable().default(null),
  waterSourceOther: optionalText(
    DWELLING_WALL_MATERIAL_OTHER_MAX_LENGTH,
    DWELLING_WALL_MATERIAL_OTHER_LENGTH_MESSAGE,
  ).default(null),
  latitude: z
    .number(DWELLING_LATITUDE_INVALID_MESSAGE)
    .min(DWELLING_LATITUDE_RANGE.min, DWELLING_LATITUDE_INVALID_MESSAGE)
    .max(DWELLING_LATITUDE_RANGE.max, DWELLING_LATITUDE_INVALID_MESSAGE)
    .nullable(),
  longitude: z
    .number(DWELLING_LONGITUDE_INVALID_MESSAGE)
    .min(DWELLING_LONGITUDE_RANGE.min, DWELLING_LONGITUDE_INVALID_MESSAGE)
    .max(DWELLING_LONGITUDE_RANGE.max, DWELLING_LONGITUDE_INVALID_MESSAGE)
    .nullable(),
  status: z.enum(EDwellingStatus, DWELLING_STATUS_INVALID_MESSAGE).default(DEFAULT_DWELLING_STATUS),
  wallMaterial: z.enum(EWallMaterial, DWELLING_MATERIAL_INVALID_MESSAGE).nullable(),
  wallMaterialOther: optionalText(
    DWELLING_WALL_MATERIAL_OTHER_MAX_LENGTH,
    DWELLING_WALL_MATERIAL_OTHER_LENGTH_MESSAGE,
  ),
  /* Techo, piso, propia y dirección: nuevos (ficha, 2026-12-01). Las solicitudes viejas no los traen. */
  roofMaterial: z.enum(ERoofMaterial, DWELLING_MATERIAL_INVALID_MESSAGE).nullable().default(null),
  roofMaterialOther: optionalText(DWELLING_WALL_MATERIAL_OTHER_MAX_LENGTH, DWELLING_WALL_MATERIAL_OTHER_LENGTH_MESSAGE).default(
    null,
  ),
  floorMaterial: z.enum(EFloorMaterial, DWELLING_MATERIAL_INVALID_MESSAGE).nullable().default(null),
  floorMaterialOther: optionalText(
    DWELLING_WALL_MATERIAL_OTHER_MAX_LENGTH,
    DWELLING_WALL_MATERIAL_OTHER_LENGTH_MESSAGE,
  ).default(null),
  isOwned: z.boolean().nullable().default(null),
  address: optionalText(DWELLING_ADDRESS_MAX_LENGTH, DWELLING_ADDRESS_LENGTH_MESSAGE).default(null),
  note: optionalText(DWELLING_TEXT_MAX_LENGTH, DWELLING_TEXT_LENGTH_MESSAGE),
};

/* Las coordenadas van las dos o ninguna. */
const hasCoordinatesPair = (value: { latitude: number | null; longitude: number | null }) =>
  (value.latitude === null) === (value.longitude === null);

interface IMaterials {
  wallMaterial: EWallMaterial | null;
  wallMaterialOther: string | null;
  roofMaterial: ERoofMaterial | null;
  roofMaterialOther: string | null;
  floorMaterial: EFloorMaterial | null;
  floorMaterialOther: string | null;
  waterSource: EWaterSource | null;
  waterSourceOther: string | null;
  hasElectricity: boolean;
  meterNumber: string | null;
}

/* Paredes, techo, piso y agua comparten el valor «OTHER». */
const OTHER_MATERIAL: string = "OTHER";

/* Con «Otro» hay que decir cuál; con cualquier otro material, el texto sobra y se descarta. */
const MATERIAL_OTHER_RULES = [
  { material: "wallMaterial", other: "wallMaterialOther", message: DWELLING_WALL_MATERIAL_OTHER_REQUIRED_MESSAGE },
  { material: "roofMaterial", other: "roofMaterialOther", message: DWELLING_ROOF_MATERIAL_OTHER_REQUIRED_MESSAGE },
  { material: "floorMaterial", other: "floorMaterialOther", message: DWELLING_FLOOR_MATERIAL_OTHER_REQUIRED_MESSAGE },
  { material: "waterSource", other: "waterSourceOther", message: DWELLING_WATER_SOURCE_OTHER_REQUIRED_MESSAGE },
] as const;

const addMaterialIssues = (value: IMaterials & { latitude: number | null; longitude: number | null }, context: z.RefinementCtx) => {
  if (!hasCoordinatesPair(value)) {
    context.addIssue({ code: "custom", path: [], message: DWELLING_COORDINATES_PAIR_MESSAGE });
  }
  for (const rule of MATERIAL_OTHER_RULES) {
    if (value[rule.material] === OTHER_MATERIAL && value[rule.other] === null) {
      context.addIssue({ code: "custom", path: [rule.other], message: rule.message });
    }
  }
};

const withoutStaleOtherMaterial = <TValue extends IMaterials>(value: TValue): TValue => ({
  ...value,
  wallMaterialOther: value.wallMaterial === EWallMaterial.OTHER ? value.wallMaterialOther : null,
  roofMaterialOther: value.roofMaterial === ERoofMaterial.OTHER ? value.roofMaterialOther : null,
  floorMaterialOther: value.floorMaterial === EFloorMaterial.OTHER ? value.floorMaterialOther : null,
  waterSourceOther: value.waterSource === EWaterSource.OTHER ? value.waterSourceOther : null,
  /* Sin luz propia no hay medidor. */
  meterNumber: value.hasElectricity ? value.meterNumber : null,
});

/* El barrio es opcional: solo viaja cuando el superadmin lo corrige (lo controla la ruta). */
export const updateDwellingSchema = z
  .object({ ...dwellingInputShape, neighborhoodId: neighborhoodRequiredSchema.optional() })
  .superRefine(addMaterialIssues)
  .transform(withoutStaleOtherMaterial);

export const createDwellingSchema = z
  .object({
    ...dwellingInputShape,
    neighborhoodId: neighborhoodRequiredSchema,
    expectedCode: z.string().min(1),
  })
  .superRefine(addMaterialIssues)
  .transform(withoutStaleOtherMaterial);

/* La vivienda de una solicitud pública: igual que el alta, sin código (se asigna al aprobar). */
/* En el formulario público el material es obligatorio (Thony, 2026-11-29); en el panel sigue opcional. */
export const submittedDwellingSchema = z
  .object({
    ...dwellingInputShape,
    neighborhoodId: neighborhoodRequiredSchema,
    wallMaterial: z.enum(EWallMaterial, DWELLING_MATERIAL_INVALID_MESSAGE),
  })
  .superRefine(addMaterialIssues)
  .transform(withoutStaleOtherMaterial);

/* Marcar varias viviendas como enviadas o atendidas (Thony, 2026-12-13): sin repetir. */
export const followUpSchema = z.object({
  dwellingIds: z
    .array(z.string().min(1, FOLLOW_UP_EMPTY_MESSAGE).max(DWELLING_ID_MAX_LENGTH))
    .min(1, FOLLOW_UP_EMPTY_MESSAGE)
    .max(FOLLOW_UP_BATCH_MAX, FOLLOW_UP_TOO_MANY_MESSAGE)
    .transform((ids) => [...new Set(ids)]),
  type: z.enum([ECensusEventType.SENT, ECensusEventType.ATTENDED], FOLLOW_UP_TYPE_INVALID_MESSAGE),
});

/* Los medios de vida de una familia, en la ficha de su jefe(a): sin repetir. */
export const livelihoodSchema = z.object({
  livelihoods: z
    .array(z.enum(ELivelihood, FAMILY_LIVELIHOOD_INVALID_MESSAGE))
    /* Obligatorio (Thony, 2026-12-02): hay que saber de qué vive la familia. */
    .min(1, FAMILY_LIVELIHOOD_REQUIRED_MESSAGE)
    .transform((values) => [...new Set(values)]),
    activityType: optionalText(FAMILY_ACTIVITY_MAX_LENGTH, FAMILY_ACTIVITY_LENGTH_MESSAGE),
  })
  .superRefine((value, context) => {
    if (isActivityTypeRequired(value.livelihoods) && !value.activityType) {
      context.addIssue({ code: "custom", path: ["activityType"], message: FAMILY_ACTIVITY_OTHER_REQUIRED_MESSAGE });
    }
  });

export const contactSchema = z
  .object({
    name: z
      .string(FAMILY_CONTACT_NAME_REQUIRED_MESSAGE)
      .trim()
      .min(1, FAMILY_CONTACT_NAME_REQUIRED_MESSAGE)
      .max(FAMILY_CONTACT_NAME_MAX_LENGTH, FAMILY_CONTACT_NAME_LENGTH_MESSAGE),
    phone: phoneSchema.refine((phone) => phone !== null, FAMILY_CONTACT_PHONE_REQUIRED_MESSAGE),
  })
  .nullable();

/* El jefe no tiene parentesco que elegir: es «Jefe(a)». Sin él, el servidor usa «Hijo(a)». */
export const relationshipSchema = z
  .enum(EFamilyRelationship, FAMILY_RELATIONSHIP_INVALID_MESSAGE)
  .refine((relationship) => relationship !== EFamilyRelationship.HEAD, FAMILY_RELATIONSHIP_INVALID_MESSAGE)
  .optional();

/* Los campos de un integrante, iguales al crear y al editar. */
const memberFields = {
  /* Con `userId` se actualizan sus datos con `person`; sin él, `person` crea a la persona. */
  person: personSchema.optional(),
  isHead: z.boolean(),
  relationship: relationshipSchema,
  contact: contactSchema.default(null),
  /* Solo si es jefe(a); sin él, los medios de vida de la familia no se tocan. */
  livelihood: livelihoodSchema.optional(),
};

/* Una fila de «Agregar integrantes»: la persona ya existe (la fila la crea antes, si hace falta). */
const batchMemberSchema = z.object({
  userId: z.string().min(1, FAMILY_MEMBER_REQUIRED_MESSAGE),
  isHead: z.boolean(),
  relationship: relationshipSchema,
});

/* Varias personas a la vez: ninguna repetida y, a lo sumo, un jefe. */
export const createMembersBatchSchema = z
  .object({
    /* Un id de familia de la vivienda o «NEW». */
    familyId: z.string().min(1).optional(),
    members: z
      .array(batchMemberSchema)
      .min(1, MEMBERS_BATCH_EMPTY_MESSAGE)
      .max(MEMBERS_BATCH_MAX, MEMBERS_BATCH_TOO_MANY_MESSAGE),
    contact: contactSchema.default(null),
  })
  .superRefine((body, context) => {
    const userIds = body.members.map((member) => member.userId);
    if (new Set(userIds).size !== userIds.length) {
      context.addIssue({ code: "custom", path: ["members"], message: MEMBERS_BATCH_DUPLICATE_MESSAGE });
    }
    if (body.members.filter((member) => member.isHead).length > 1) {
      context.addIssue({ code: "custom", path: ["members"], message: MEMBERS_BATCH_ONE_HEAD_MESSAGE });
    }
  });

/* Una persona nueva necesita sus datos: sin `userId`, `person` es obligatorio. */
export const createMemberSchema = z
  .object({
    userId: z.string().min(1).optional(),
    /* Un id de familia de la vivienda o «NEW». */
    familyId: z.string().min(1).optional(),
    ...memberFields,
  })
  .refine((body) => body.userId !== undefined || body.person !== undefined, {
    message: FAMILY_MEMBER_REQUIRED_MESSAGE,
  });

export const updateMemberSchema = z.object({
  /* Para moverlo: otra familia de la vivienda o «NEW». Sin él, se queda en la suya. */
  familyId: z.string().min(1).optional(),
  ...memberFields,
});

export type TCreateMemberBody = z.infer<typeof createMemberSchema>;
export type TCreateMembersBatchBody = z.infer<typeof createMembersBatchSchema>;
export type TUpdateMemberBody = z.infer<typeof updateMemberSchema>;
