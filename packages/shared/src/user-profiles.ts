/**
 * Datos del censo de una persona (empadronamiento): DNI, fecha de nacimiento, género y
 * condiciones de prioridad. Todos opcionales. Son datos sensibles: solo los ven los admins y
 * nunca viajan en la lista de usuarios, solo en el detalle de uno.
 */
import { isIsoDate } from "./dates";
import type { IPersonName } from "./people";

export const DOCUMENT_NUMBER_LENGTH = 8;
export const CONDITION_NOTE_MAX_LENGTH = 500;
/* El tipo de enfermedad: el largo de «concepto». */
export const CHRONIC_ILLNESS_MAX_LENGTH = 160;
export const GESTATION_MONTHS_RANGE = { min: 1, max: 9 } as const;
/* Cuál es la discapacidad cuando se elige «Otra»: el largo de «concepto». */
export const DISABILITY_OTHER_MAX_LENGTH = 160;

export const DOCUMENT_NUMBER_INVALID_MESSAGE = "El DNI tiene 8 dígitos.";
export const BIRTH_DATE_INVALID_MESSAGE = "Elige una fecha de nacimiento válida.";
export const BIRTH_DATE_FUTURE_MESSAGE = "La fecha de nacimiento no puede ser futura.";
export const GENDER_INVALID_MESSAGE = "Elige el género.";
export const CONDITION_INVALID_MESSAGE = "Hay una condición que no existe.";
export const CONDITION_NOTE_LENGTH_MESSAGE = "El detalle va hasta 500 letras.";
export const GESTATION_MONTHS_INVALID_MESSAGE = "Elige los meses de gestación (1 a 9).";
export const DISABILITY_TYPE_INVALID_MESSAGE = "Elige el tipo de discapacidad.";
export const DISABILITY_OTHER_REQUIRED_MESSAGE = "Escribe qué discapacidad tiene.";
export const DISABILITY_OTHER_LENGTH_MESSAGE = "La discapacidad va hasta 160 letras.";
export const CHRONIC_ILLNESS_REQUIRED_MESSAGE = "Escribe qué enfermedad tiene.";
export const CHRONIC_ILLNESS_LENGTH_MESSAGE = "La enfermedad va hasta 160 letras.";
export const PERSONAL_DAMAGE_INVALID_MESSAGE = "Elige un daño de la lista.";

const DOCUMENT_NUMBER_PATTERN = /^\d{8}$/;

export const isValidDocumentNumber = (value: string): boolean => DOCUMENT_NUMBER_PATTERN.test(value);

/** Si es una fecha que existe y no es posterior a `today` (ambas «AAAA-MM-DD»). */
export const isValidBirthDate = (value: string, today: string): boolean =>
  isIsoDate(value) && value <= today;

export enum EGender {
  FEMALE = "FEMALE",
  MALE = "MALE",
}

export const genderLabels: Record<EGender, string> = {
  [EGender.FEMALE]: "Femenino",
  [EGender.MALE]: "Masculino",
};

/** Condiciones de prioridad. Sumar una es sumar una constante y su etiqueta. */
export enum EUserCondition {
  PREGNANT = "PREGNANT",
  POSTPARTUM = "POSTPARTUM",
  DISABILITY = "DISABILITY",
  CHRONIC_ILLNESS = "CHRONIC_ILLNESS",
}

export const userConditionLabels: Record<EUserCondition, string> = {
  [EUserCondition.PREGNANT]: "Gestante",
  [EUserCondition.POSTPARTUM]: "Dio a luz recientemente",
  [EUserCondition.DISABILITY]: "Con discapacidad",
  [EUserCondition.CHRONIC_ILLNESS]: "Enfermedad crónica",
};

/** Tipo de discapacidad, como lo pide la ficha de empadronamiento (Thony, 2026-12-01). */
export enum EDisabilityType {
  PHYSICAL = "PHYSICAL",
  VISUAL = "VISUAL",
  HEARING = "HEARING",
  INTELLECTUAL = "INTELLECTUAL",
  PSYCHOSOCIAL = "PSYCHOSOCIAL",
  MULTIPLE = "MULTIPLE",
  /* Con ella se escribe cuál es (`disabilityOther`). */
  OTHER = "OTHER",
}

export const disabilityTypeLabels: Record<EDisabilityType, string> = {
  [EDisabilityType.PHYSICAL]: "Física o motora",
  [EDisabilityType.VISUAL]: "Visual",
  [EDisabilityType.HEARING]: "Auditiva",
  [EDisabilityType.INTELLECTUAL]: "Intelectual",
  [EDisabilityType.PSYCHOSOCIAL]: "Psicosocial o mental",
  [EDisabilityType.MULTIPLE]: "Múltiple",
  [EDisabilityType.OTHER]: "Otra",
};

/** «Visual»; con «Otra», lo que se escribió. */
export const disabilityLabelOf = (
  details: Partial<Pick<IUserProfileInput, "disabilityType" | "disabilityOther">>,
): string | null => {
  if (!details.disabilityType) {
    return null;
  }
  return details.disabilityType === EDisabilityType.OTHER && details.disabilityOther
    ? details.disabilityOther
    : disabilityTypeLabels[details.disabilityType];
};

export const isDisabilityType = (value: string): value is EDisabilityType => value in disabilityTypeLabels;

/** Daños personales del evento (ficha, 2026-12-01). Sin dato = ninguno. */
export enum EPersonalDamage {
  INJURED = "INJURED",
  MISSING = "MISSING",
  DECEASED = "DECEASED",
}

export const personalDamageLabels: Record<EPersonalDamage, string> = {
  [EPersonalDamage.INJURED]: "Lesionado(a)",
  [EPersonalDamage.MISSING]: "Desaparecido(a)",
  [EPersonalDamage.DECEASED]: "Fallecido(a)",
};

export const isPersonalDamage = (value: string): value is EPersonalDamage => value in personalDamageLabels;

export const isGender = (value: string): value is EGender => value in genderLabels;
export const isUserCondition = (value: string): value is EUserCondition =>
  value in userConditionLabels;

/**
 * Lo que viaja al crear o editar. `null` = sin dato. Los datos de una condición (meses, tipo,
 * enfermedad) solo se guardan si la persona tiene esa condición.
 */
export interface IUserProfileInput {
  documentNumber: string | null;
  /** «AAAA-MM-DD». */
  birthDate: string | null;
  gender: EGender | null;
  conditions: EUserCondition[];
  conditionNote: string | null;
  /** `null` = ninguno. */
  personalDamage: EPersonalDamage | null;
  /** Con «Gestante»: meses de gestación al registrarla (1 a 9). */
  gestationMonths: number | null;
  /** Con «Con discapacidad». */
  disabilityType: EDisabilityType | null;
  /** Con el tipo «Otra»: cuál es (máx. 160). */
  disabilityOther: string | null;
  /** Con «Enfermedad crónica»: cuál (máx. 160). */
  chronicIllness: string | null;
}

/** Lo que acompaña a cada condición en la ficha. */
export type TConditionDetails = Pick<
  IUserProfileInput,
  "gestationMonths" | "disabilityType" | "disabilityOther" | "chronicIllness"
>;

/** «Gestante (5 meses)», «Con discapacidad (visual)», «Enfermedad crónica (diabetes)»; sin dato, solo la etiqueta. */
export const conditionLabelOf = (condition: EUserCondition, details: Partial<TConditionDetails>): string => {
  const label = userConditionLabels[condition];
  const detail =
    condition === EUserCondition.PREGNANT && details.gestationMonths
      ? `${details.gestationMonths} ${details.gestationMonths === 1 ? "mes" : "meses"}`
      : condition === EUserCondition.DISABILITY && details.disabilityType
        ? details.disabilityType === EDisabilityType.OTHER && details.disabilityOther
          ? details.disabilityOther
          : disabilityTypeLabels[details.disabilityType].toLowerCase()
        : condition === EUserCondition.CHRONIC_ILLNESS && details.chronicIllness
          ? details.chronicIllness
          : null;
  return detail ? `${label} (${detail})` : label;
};

/** Los datos del censo tal como los devuelve la API. */
export type IUserProfile = IUserProfileInput;

export const EMPTY_USER_PROFILE: IUserProfile = {
  documentNumber: null,
  birthDate: null,
  gender: null,
  conditions: [],
  conditionNote: null,
  personalDamage: null,
  gestationMonths: null,
  disabilityType: null,
  disabilityOther: null,
  chronicIllness: null,
};

/** Alguien que ya existe y se parece a lo que se está registrando. */
export interface IPersonMatchResource extends IPersonName {
  id: string;
  /** Su DNI, si tiene: con un DNI distinto al escrito, no es la misma persona. */
  documentNumber: string | null;
  /**
   * El código de la vivienda donde ya integra una familia («SR-0007»); `null` si no está en
   * ninguna. Una persona integra una sola familia: para traerla, antes se la quita de allá.
   */
  dwellingCode: string | null;
}

/** Lo que devuelve la consulta de DNI (RENIEC) para autocompletar a una persona nueva. */
export interface IDocumentLookupResource {
  firstName: string;
  paternalLastName: string;
  maternalLastName: string;
  /** «AAAA-MM-DD», si vino. */
  birthDate: string | null;
  gender: EGender | null;
}
