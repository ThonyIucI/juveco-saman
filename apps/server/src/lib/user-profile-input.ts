import {
  BIRTH_DATE_FUTURE_MESSAGE,
  BIRTH_DATE_INVALID_MESSAGE,
  CHRONIC_ILLNESS_LENGTH_MESSAGE,
  CHRONIC_ILLNESS_MAX_LENGTH,
  CHRONIC_ILLNESS_REQUIRED_MESSAGE,
  CONDITION_INVALID_MESSAGE,
  CONDITION_NOTE_LENGTH_MESSAGE,
  CONDITION_NOTE_MAX_LENGTH,
  DISABILITY_OTHER_LENGTH_MESSAGE,
  DISABILITY_OTHER_MAX_LENGTH,
  DISABILITY_OTHER_REQUIRED_MESSAGE,
  DISABILITY_TYPE_INVALID_MESSAGE,
  DOCUMENT_NUMBER_INVALID_MESSAGE,
  EDisabilityType,
  EGender,
  EPersonalDamage,
  EUserCondition,
  GENDER_INVALID_MESSAGE,
  GESTATION_MONTHS_INVALID_MESSAGE,
  GESTATION_MONTHS_RANGE,
  PERSONAL_DAMAGE_INVALID_MESSAGE,
  isGender,
  isUserCondition,
  isValidBirthDate,
  isValidDocumentNumber,
} from "@juveco/shared/user-profiles";
import { isIsoDate, todayInLima } from "@juveco/shared/dates";
import { z } from "zod";

/**
 * Validación de los datos del censo de una persona (`details`). Todo es opcional: los textos
 * vacíos o `null` se guardan como `null`.
 */

const emptyToNull = (value: string) => (value === "" ? null : value);

/* 8 dígitos; sin espacios ni guiones. Vacío o `null` = sin DNI. */
export const documentNumberSchema = z
  .string(DOCUMENT_NUMBER_INVALID_MESSAGE)
  .trim()
  .refine((value) => value === "" || isValidDocumentNumber(value), DOCUMENT_NUMBER_INVALID_MESSAGE)
  .transform(emptyToNull)
  .nullable();

/* «AAAA-MM-DD», que exista y no sea futura. */
export const birthDateSchema = z
  .string(BIRTH_DATE_INVALID_MESSAGE)
  .trim()
  .refine((value) => value === "" || isIsoDate(value), BIRTH_DATE_INVALID_MESSAGE)
  .refine((value) => value === "" || !isIsoDate(value) || isValidBirthDate(value, todayInLima()), BIRTH_DATE_FUTURE_MESSAGE)
  .transform(emptyToNull)
  .nullable();

const genderSchema = z
  .string(GENDER_INVALID_MESSAGE)
  .refine(isGender, GENDER_INVALID_MESSAGE)
  .transform((value) => value as EGender)
  .nullable();

const conditionsSchema = z
  .array(z.string(CONDITION_INVALID_MESSAGE).refine(isUserCondition, CONDITION_INVALID_MESSAGE))
  .transform((values) => [...new Set(values)] as EUserCondition[]);

const conditionNoteSchema = z
  .string(CONDITION_NOTE_LENGTH_MESSAGE)
  .trim()
  .max(CONDITION_NOTE_MAX_LENGTH, CONDITION_NOTE_LENGTH_MESSAGE)
  .transform(emptyToNull)
  .nullable();

/*
  Los datos de cada condición (ficha, 2026-12-01) se guardan solo si la persona la tiene: si se le
  quita «Gestante», sus meses se descartan. Con la condición marcada son obligatorios (abajo); las
  personas registradas antes sin ellos se completan la próxima vez que se editen.
*/
const profileObjectSchema = z.object({
  documentNumber: documentNumberSchema.default(null),
  birthDate: birthDateSchema.default(null),
  gender: genderSchema.default(null),
  conditions: conditionsSchema.default([]),
  conditionNote: conditionNoteSchema.default(null),
  personalDamage: z.enum(EPersonalDamage, PERSONAL_DAMAGE_INVALID_MESSAGE).nullable().default(null),
  gestationMonths: z
    .number(GESTATION_MONTHS_INVALID_MESSAGE)
    .int(GESTATION_MONTHS_INVALID_MESSAGE)
    .min(GESTATION_MONTHS_RANGE.min, GESTATION_MONTHS_INVALID_MESSAGE)
    .max(GESTATION_MONTHS_RANGE.max, GESTATION_MONTHS_INVALID_MESSAGE)
    .nullable()
    .default(null),
  disabilityType: z.enum(EDisabilityType, DISABILITY_TYPE_INVALID_MESSAGE).nullable().default(null),
  disabilityOther: z
    .string(DISABILITY_OTHER_LENGTH_MESSAGE)
    .trim()
    .max(DISABILITY_OTHER_MAX_LENGTH, DISABILITY_OTHER_LENGTH_MESSAGE)
    .transform(emptyToNull)
    .nullable()
    .default(null),
  chronicIllness: z
    .string(CHRONIC_ILLNESS_LENGTH_MESSAGE)
    .trim()
    .max(CHRONIC_ILLNESS_MAX_LENGTH, CHRONIC_ILLNESS_LENGTH_MESSAGE)
    .transform(emptyToNull)
    .nullable()
    .default(null),
});

/* Marcar una condición es opcional; marcada, su dato es obligatorio (Thony, 2026-12-03). */
const CONDITION_DETAILS = [
  { condition: EUserCondition.PREGNANT, field: "gestationMonths", message: GESTATION_MONTHS_INVALID_MESSAGE },
  { condition: EUserCondition.DISABILITY, field: "disabilityType", message: DISABILITY_TYPE_INVALID_MESSAGE },
  { condition: EUserCondition.CHRONIC_ILLNESS, field: "chronicIllness", message: CHRONIC_ILLNESS_REQUIRED_MESSAGE },
] as const;

const isOtherDisability = (profile: Pick<z.infer<typeof profileObjectSchema>, "conditions" | "disabilityType">) =>
  profile.conditions.includes(EUserCondition.DISABILITY) && profile.disabilityType === EDisabilityType.OTHER;

export const userProfileSchema = profileObjectSchema
  .superRefine((profile, context) => {
    for (const { condition, field, message } of CONDITION_DETAILS) {
      if (profile.conditions.includes(condition) && profile[field] === null) {
        context.addIssue({ code: "custom", path: [field], message });
      }
    }
    /* Con discapacidad «Otra», hay que decir cuál (Thony, 2026-12-08). */
    if (isOtherDisability(profile) && profile.disabilityOther === null) {
      context.addIssue({ code: "custom", path: ["disabilityOther"], message: DISABILITY_OTHER_REQUIRED_MESSAGE });
    }
  })
  .transform((profile) => {
  const has = (condition: EUserCondition) => profile.conditions.includes(condition);
  return {
    ...profile,
    gestationMonths: has(EUserCondition.PREGNANT) ? profile.gestationMonths : null,
    disabilityType: has(EUserCondition.DISABILITY) ? profile.disabilityType : null,
    disabilityOther: isOtherDisability(profile) ? profile.disabilityOther : null,
    chronicIllness: has(EUserCondition.CHRONIC_ILLNESS) ? profile.chronicIllness : null,
  };
});

export type TUserProfileBody = z.infer<typeof userProfileSchema>;
