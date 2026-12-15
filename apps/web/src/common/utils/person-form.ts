import { isIsoDate, todayInLima } from "@juveco/shared/dates";
import {
  FIRST_NAME_LENGTH_MESSAGE,
  type IPersonInput,
  MATERNAL_LAST_NAME_LENGTH_MESSAGE,
  PATERNAL_LAST_NAME_LENGTH_MESSAGE,
  PERSON_NAME_MAX_LENGTH,
  PERSON_NAME_MIN_LENGTH,
  PERSON_NOTE_LENGTH_MESSAGE,
  PERSON_NOTE_MAX_LENGTH,
} from "@juveco/shared/people";
import {
  BIRTH_DATE_FUTURE_MESSAGE,
  BIRTH_DATE_INVALID_MESSAGE,
  CHRONIC_ILLNESS_LENGTH_MESSAGE,
  CHRONIC_ILLNESS_MAX_LENGTH,
  CHRONIC_ILLNESS_REQUIRED_MESSAGE,
  CONDITION_NOTE_LENGTH_MESSAGE,
  CONDITION_NOTE_MAX_LENGTH,
  DISABILITY_OTHER_LENGTH_MESSAGE,
  DISABILITY_OTHER_MAX_LENGTH,
  DISABILITY_OTHER_REQUIRED_MESSAGE,
  DISABILITY_TYPE_INVALID_MESSAGE,
  DOCUMENT_NUMBER_INVALID_MESSAGE,
  EDisabilityType,
  type EGender,
  GENDER_INVALID_MESSAGE,
  GESTATION_MONTHS_INVALID_MESSAGE,
  EUserCondition,
  type IUserProfile,
  type IUserProfileInput,
  isDisabilityType,
  isGender,
  isPersonalDamage,
  isValidDocumentNumber,
} from "@juveco/shared/user-profiles";
import { DEFAULT_COUNTRY_PREFIX, type IPhone, phoneError } from "@juveco/shared/phones";
import type { IUserDetailResource, IUserResource } from "@juveco/shared/users";
import {
  WHATSAPP_USERNAME_INVALID_MESSAGE,
  WHATSAPP_USERNAME_MAX_LENGTH,
  isValidWhatsAppUsername,
  toWhatsAppUsername,
} from "@juveco/shared/whatsapp";
import z from "zod";

/**
 * El formulario de una persona: sus campos, su validación, sus valores iniciales y cómo se
 * mandan a la API.
 */

/* La «@» del principio no cuenta para el largo: se guarda sin ella. */
export const USERNAME_INPUT_MAX_LENGTH = WHATSAPP_USERNAME_MAX_LENGTH + 1;

const WRITTEN_DATE_PATTERN = /^(\d{2})\/(\d{2})\/(\d{4})$/;
const WRITTEN_DATE_LENGTH = 10;

/** «05/11/2026» → «2026-11-05»; `null` si no es una fecha que existe. */
export const writtenDateToIso = (text: string): string | null => {
  const match = WRITTEN_DATE_PATTERN.exec(text.trim());
  if (!match) {
    return null;
  }
  const [, day, month, year] = match;
  const iso = `${year}-${month}-${day}`;
  return isIsoDate(iso) ? iso : null;
};

/** «2026-11-05» → «05/11/2026». */
export const isoToWrittenDate = (iso: string): string => {
  const [year, month, day] = iso.split("-");
  return `${day}/${month}/${year}`;
};

/** Solo dígitos, con las barras puestas solas: «05112026» → «05/11/2026». */
export const formatWrittenDateInput = (raw: string): string => {
  const digits = raw.replace(/\D/g, "").slice(0, 8);
  const parts = [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)].filter(Boolean);
  return parts.join("/");
};

/* Vacía es válida; incompleta o inexistente no; y no puede ser futura. */
const birthDateError = (text: string): string | null => {
  if (text === "") {
    return null;
  }
  const iso = text.length === WRITTEN_DATE_LENGTH ? writtenDateToIso(text) : null;
  if (!iso) {
    return BIRTH_DATE_INVALID_MESSAGE;
  }
  return iso > todayInLima() ? BIRTH_DATE_FUTURE_MESSAGE : null;
};

export const EMPTY_PHONE: IPhone = { countryPrefix: DEFAULT_COUNTRY_PREFIX, number: "" };

export const personFormSchema = z.object({
  firstName: z
    .string()
    .trim()
    .min(PERSON_NAME_MIN_LENGTH, FIRST_NAME_LENGTH_MESSAGE)
    .max(PERSON_NAME_MAX_LENGTH, FIRST_NAME_LENGTH_MESSAGE),
  paternalLastName: z.string().trim().max(PERSON_NAME_MAX_LENGTH, PATERNAL_LAST_NAME_LENGTH_MESSAGE),
  maternalLastName: z.string().trim().max(PERSON_NAME_MAX_LENGTH, MATERNAL_LAST_NAME_LENGTH_MESSAGE),
  /* "" = sin barrio. El select solo ofrece los de la lista. */
  neighborhoodId: z.string(),
  /* El número es opcional; si se escribe, tiene que servir para ese país. */
  phone: z.object({ countryPrefix: z.string(), number: z.string() }).superRefine((phone, context) => {
    const message = phone.number ? phoneError(phone.countryPrefix, phone.number) : null;
    if (message) {
      context.addIssue({ code: "custom", message });
    }
  }),
  /* Opcional, con o sin «@». */
  whatsappUsername: z.string().refine((value) => {
    const username = toWhatsAppUsername(value);
    return username === "" || isValidWhatsAppUsername(username);
  }, WHATSAPP_USERNAME_INVALID_MESSAGE),
  note: z.string().max(PERSON_NOTE_MAX_LENGTH, PERSON_NOTE_LENGTH_MESSAGE),
  /* Datos del censo: opcionales, salvo el género. */
  documentNumber: z
    .string()
    .trim()
    .refine((value) => value === "" || isValidDocumentNumber(value), DOCUMENT_NUMBER_INVALID_MESSAGE),
  /* Como se escribe: «día/mes/año». */
  birthDate: z.string().superRefine((value, context) => {
    const message = birthDateError(value);
    if (message) {
      context.addIssue({ code: "custom", message });
    }
  }),
  /* Obligatorio: femenino o masculino (Thony, 2026-11-30). */
  gender: z.string().refine(isGender, GENDER_INVALID_MESSAGE),
  conditions: z.array(z.string()),
  conditionNote: z.string().max(CONDITION_NOTE_MAX_LENGTH, CONDITION_NOTE_LENGTH_MESSAGE),
  /*
    Ficha de empadronamiento (2026-12-01). "" = ninguno / sin dato. Los de cada condición se piden
    en su campo (solo con la condición marcada), no acá: el esquema no sabe qué condiciones hay.
  */
  personalDamage: z.string(),
  gestationMonths: z.string(),
  disabilityType: z.string(),
  disabilityOther: z.string().max(DISABILITY_OTHER_MAX_LENGTH, DISABILITY_OTHER_LENGTH_MESSAGE),
  chronicIllness: z.string().max(CHRONIC_ILLNESS_MAX_LENGTH, CHRONIC_ILLNESS_LENGTH_MESSAGE),
});

export type TPersonFormValues = z.input<typeof personFormSchema>;

/* El dato que pide cada condición: marcarla es opcional, pero marcada, su dato es obligatorio. */
const CONDITION_DETAILS = [
  { condition: EUserCondition.PREGNANT, field: "gestationMonths", message: GESTATION_MONTHS_INVALID_MESSAGE },
  { condition: EUserCondition.DISABILITY, field: "disabilityType", message: DISABILITY_TYPE_INVALID_MESSAGE },
  { condition: EUserCondition.CHRONIC_ILLNESS, field: "chronicIllness", message: CHRONIC_ILLNESS_REQUIRED_MESSAGE },
] as const;

/**
 * Para el `superRefine` de cada formulario de persona. Va en el esquema del formulario y no en el
 * campo: así se exige aunque la pestaña con las condiciones no esté abierta al guardar.
 */
export const addConditionDetailIssues = (
  value: Pick<
    TPersonFormValues,
    "conditions" | "gestationMonths" | "disabilityType" | "disabilityOther" | "chronicIllness"
  >,
  context: z.RefinementCtx,
): void => {
  for (const { condition, field, message } of CONDITION_DETAILS) {
    if (value.conditions.includes(condition) && value[field].trim() === "") {
      context.addIssue({ code: "custom", path: [field], message });
    }
  }
  /* Con discapacidad «Otra», hay que decir cuál (Thony, 2026-12-08). */
  if (isOtherDisability(value) && value.disabilityOther.trim() === "") {
    context.addIssue({ code: "custom", path: ["disabilityOther"], message: DISABILITY_OTHER_REQUIRED_MESSAGE });
  }
};

/** Marcó «Con discapacidad» y eligió el tipo «Otra». */
export const isOtherDisability = (value: Pick<TPersonFormValues, "conditions" | "disabilityType">): boolean =>
  value.conditions.includes(EUserCondition.DISABILITY) && value.disabilityType === EDisabilityType.OTHER;
/** Lo que llega ya escrito al crear desde un buscador («Crear «Ana»»), o el último barrio. */
export interface IPersonInitialValues {
  firstName?: string;
  /** Un DNI ya escrito en el buscador. */
  documentNumber?: string;
  neighborhoodId?: string;
  /** Ya separado en prefijo y número: «+51 987…» no puede quedar como «51987…». */
  phone?: IPhone;
}

/*
  El último barrio con que se creó una persona: por lo general se cargan varias seguidas del
  mismo barrio (Thony, 2026-11-08). En `localStorage` y por administrador: sobrevive a recargar
  y a cerrar sesión, y quien entra en el mismo navegador no hereda el de otro. Si el
  navegador lo bloquea, simplemente arranca sin barrio.
*/
const LAST_NEIGHBORHOOD_KEY = "juveco:last-neighborhood:";

export const readLastNeighborhood = (personId: string): string => {
  try {
    return localStorage.getItem(`${LAST_NEIGHBORHOOD_KEY}${personId}`) ?? "";
  } catch {
    return "";
  }
};

/** Solo se recuerda un barrio usado: crear a alguien sin barrio no borra el anterior. */
export const rememberNeighborhood = (personId: string, neighborhoodId: string | null | undefined): void => {
  if (!neighborhoodId) {
    return;
  }
  try {
    localStorage.setItem(`${LAST_NEIGHBORHOOD_KEY}${personId}`, neighborhoodId);
  } catch {
    /* Sin almacenamiento disponible no se recuerda: no es un error para quien carga. */
  }
};

/** Los campos del censo del formulario, desde los datos guardados (o vacíos). */
export const buildDetailsDefaults = (details?: IUserProfile) => ({
  documentNumber: details?.documentNumber ?? "",
  birthDate: details?.birthDate ? isoToWrittenDate(details.birthDate) : "",
  gender: details?.gender ?? "",
  conditions: details?.conditions ?? [],
  conditionNote: details?.conditionNote ?? "",
  personalDamage: details?.personalDamage ?? "",
  gestationMonths: details?.gestationMonths ? String(details.gestationMonths) : "",
  disabilityType: details?.disabilityType ?? "",
  disabilityOther: details?.disabilityOther ?? "",
  chronicIllness: details?.chronicIllness ?? "",
});

/** `user` con `details` (de `GET /users/:id`) llena también el censo. */
export const buildPersonDefaults = (
  user?: IUserResource | IUserDetailResource,
  initialValues?: IPersonInitialValues,
): TPersonFormValues => ({
  firstName: user?.firstName ?? initialValues?.firstName ?? "",
  paternalLastName: user?.paternalLastName ?? "",
  maternalLastName: user?.maternalLastName ?? "",
  neighborhoodId: user ? (user.neighborhood?.id ?? "") : (initialValues?.neighborhoodId ?? ""),
  phone: user?.phone ?? initialValues?.phone ?? EMPTY_PHONE,
  whatsappUsername: user?.whatsappUsername ?? "",
  note: user?.note ?? "",
  ...buildDetailsDefaults(user && "details" in user ? user.details : undefined),
  documentNumber:
    user && "details" in user ? (user.details.documentNumber ?? "") : (initialValues?.documentNumber ?? ""),
});

/* Un campo con dato: texto no vacío, lista con algo, celular con número. */
const isFilledValue = (value: unknown): boolean => {
  if (typeof value === "string") {
    return value.trim() !== "";
  }
  if (Array.isArray(value)) {
    return value.length > 0;
  }
  if (value !== null && typeof value === "object" && "number" in value) {
    return String(value.number).trim() !== "";
  }
  return value !== null && value !== undefined;
};

/**
 * Al elegir «Es esta persona» (Thony, 2026-12-14): lo escrito o traído de RENIEC reemplaza lo que
 * ya tenía; lo que quedó vacío conserva su dato (por ejemplo, su celular).
 */
export const mergeFilledPersonValues = (typed: TPersonFormValues, existing: TPersonFormValues): TPersonFormValues => {
  const merged = Object.entries(existing).map(([key, value]) => {
    const typedValue = typed[key as keyof TPersonFormValues];
    return [key, isFilledValue(typedValue) ? typedValue : value];
  });
  return Object.fromEntries(merged) as TPersonFormValues;
};

/** Cómo se muestra el WhatsApp en el formulario: un solo campo a la vez. */
export type TWhatsAppMode = "phone" | "username";

/** Número si lo tiene (o si no tiene ninguno); usuario solo si no hay número. */
export const initialWhatsAppMode = (values: TPersonFormValues): TWhatsAppMode => {
  const hasOnlyUsername = values.phone.number === "" && values.whatsappUsername !== "";
  return hasOnlyUsername ? "username" : "phone";
};

/** Los textos vacíos viajan como `null`. */
export const toPersonPayload = (value: TPersonFormValues): IPersonInput => ({
  firstName: value.firstName.trim(),
  paternalLastName: value.paternalLastName.trim() || null,
  maternalLastName: value.maternalLastName.trim() || null,
  neighborhoodId: value.neighborhoodId || null,
  phone: value.phone.number ? value.phone : null,
  whatsappUsername: toWhatsAppUsername(value.whatsappUsername) || null,
  note: value.note.trim() || null,
});

/** Los datos del censo del formulario, como viajan a la API. Los de una condición, solo si la tiene. */
export const toDetailsPayload = (value: TPersonFormValues): IUserProfileInput => {
  const conditions = value.conditions as EUserCondition[];
  const has = (condition: EUserCondition) => conditions.includes(condition);
  const months = Number(value.gestationMonths);
  return {
    documentNumber: value.documentNumber.trim() || null,
    birthDate: writtenDateToIso(value.birthDate),
    gender: isGender(value.gender) ? (value.gender as EGender) : null,
    conditions,
    conditionNote: value.conditionNote.trim() || null,
    personalDamage: isPersonalDamage(value.personalDamage) ? value.personalDamage : null,
    gestationMonths: has(EUserCondition.PREGNANT) && Number.isInteger(months) && months > 0 ? months : null,
    disabilityType:
      has(EUserCondition.DISABILITY) && isDisabilityType(value.disabilityType) ? value.disabilityType : null,
    disabilityOther: isOtherDisability(value) ? value.disabilityOther.trim() || null : null,
    chronicIllness: has(EUserCondition.CHRONIC_ILLNESS) ? value.chronicIllness.trim() || null : null,
  };
};

const pickText = (written: string, existing: string): string => (written.trim() !== "" ? written : existing);

/**
 * Al reconocer que quien se registra ya existe: lo escrito manda y lo que se dejó vacío conserva
 * lo que ya tenía. El barrio del formulario nuevo suele venir solo (el último usado): reemplaza al
 * suyo únicamente si se eligió a mano (`isPlaceChosen`) o si no tenía.
 */
export const mergePersonValues = (
  written: TPersonFormValues,
  existing: TPersonFormValues,
  isPlaceChosen: boolean,
): TPersonFormValues => ({
  firstName: pickText(written.firstName, existing.firstName),
  paternalLastName: pickText(written.paternalLastName, existing.paternalLastName),
  maternalLastName: pickText(written.maternalLastName, existing.maternalLastName),
  neighborhoodId:
    isPlaceChosen || existing.neighborhoodId === ""
      ? pickText(written.neighborhoodId, existing.neighborhoodId)
      : existing.neighborhoodId,
  phone: written.phone.number.trim() !== "" ? written.phone : existing.phone,
  whatsappUsername: pickText(written.whatsappUsername, existing.whatsappUsername),
  note: pickText(written.note, existing.note),
  documentNumber: pickText(written.documentNumber, existing.documentNumber),
  birthDate: pickText(written.birthDate, existing.birthDate),
  gender: pickText(written.gender, existing.gender),
  conditions: written.conditions.length > 0 ? written.conditions : existing.conditions,
  conditionNote: pickText(written.conditionNote, existing.conditionNote),
  personalDamage: pickText(written.personalDamage, existing.personalDamage),
  gestationMonths: pickText(written.gestationMonths, existing.gestationMonths),
  disabilityType: pickText(written.disabilityType, existing.disabilityType),
  disabilityOther: pickText(written.disabilityOther, existing.disabilityOther),
  chronicIllness: pickText(written.chronicIllness, existing.chronicIllness),
});

/** Si se escribió algún dato del censo (al crear, solo entonces se manda `details`). */
export const hasDetailsData = (value: TPersonFormValues): boolean =>
  value.documentNumber.trim() !== "" ||
  value.birthDate !== "" ||
  value.gender !== "" ||
  value.conditions.length > 0 ||
  value.conditionNote.trim() !== "" ||
  value.personalDamage !== "";
