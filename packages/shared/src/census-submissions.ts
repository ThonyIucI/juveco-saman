import type { ICensusEventResource } from "./census-events";
import type { ICompleteness } from "./completeness";
import type { IDwellingInput } from "./dwellings";
import type { EFamilyRelationship, IFamilyContact, IFamilyLivelihood } from "./families";
import type { INeighborhood } from "./neighborhoods";
import type { IPersonInput } from "./people";
import type { IPhone } from "./phones";
import type { IUserProfileInput } from "./user-profiles";

/**
 * Solicitudes de empadronamiento (decisión 11 del plan): lo que cualquiera envía desde el
 * formulario público. No toca usuarios ni viviendas hasta que un admin lo aprueba.
 */

/**
 * - `PENDING`: llegó y nadie la ha visto.
 * - `IN_REVIEW`: ya se le mandó a la familia el mensaje para que confirme sus datos y se espera su
 *   respuesta (Thony, 2026-12-03). Se sigue corrigiendo, aprobando o rechazando como una pendiente.
 * - `APPROVED` / `REJECTED`: ya decidida.
 */
export enum ECensusSubmissionStatus {
  PENDING = "PENDING",
  IN_REVIEW = "IN_REVIEW",
  APPROVED = "APPROVED",
  REJECTED = "REJECTED",
}

export const censusSubmissionStatusLabels: Record<ECensusSubmissionStatus, string> = {
  [ECensusSubmissionStatus.PENDING]: "Pendiente",
  [ECensusSubmissionStatus.IN_REVIEW]: "En revisión",
  [ECensusSubmissionStatus.APPROVED]: "Aprobada",
  [ECensusSubmissionStatus.REJECTED]: "Rechazada",
};

/** Todavía sin decidir (pendiente o en revisión): se corrige, se aprueba o se rechaza. */
export const isOpenSubmissionStatus = (status: ECensusSubmissionStatus): boolean =>
  status === ECensusSubmissionStatus.PENDING || status === ECensusSubmissionStatus.IN_REVIEW;

export const CENSUS_MEMBERS_MAX = 20;
/* Envíos por IP en una hora: de sobra para un voluntario que censa casa por casa. */
export const CENSUS_SUBMISSIONS_PER_HOUR = 30;
export const CENSUS_SUBMITTER_NAME_MAX_LENGTH = 120;
export const CENSUS_REJECT_REASON_MAX_LENGTH = 500;

export const CENSUS_MEMBERS_EMPTY_MESSAGE = "Agrega al menos a una persona de la vivienda.";
export const CENSUS_MEMBERS_TOO_MANY_MESSAGE = `Se pueden registrar hasta ${CENSUS_MEMBERS_MAX} personas por vivienda.`;
export const CENSUS_ONE_HEAD_MESSAGE = "Marca a una sola persona como jefe(a) de hogar.";
export const CENSUS_SUBMITTER_NAME_MESSAGE = "Escribe tu nombre.";
export const CENSUS_SUBMITTER_NAME_LENGTH_MESSAGE = "Tu nombre va hasta 120 caracteres.";
export const CENSUS_SUBMITTER_PHONE_MESSAGE = "Escribe tu celular para poder llamarte si falta algo.";
export const CENSUS_REJECT_REASON_MESSAGE = "Escribe el motivo del rechazo.";
export const CENSUS_REJECT_REASON_LENGTH_MESSAGE = "El motivo va hasta 500 caracteres.";
export const CENSUS_TOO_MANY_MESSAGE = "Se enviaron muchas solicitudes desde esta conexión. Intenta en una hora.";
export const CENSUS_CAPTCHA_MESSAGE = "No pudimos verificar que no eres un robot. Recarga la página e intenta otra vez.";
export const CENSUS_NOT_PENDING_MESSAGE = "Esta solicitud ya fue revisada.";
export const CENSUS_NOT_FOUND_MESSAGE = "No encontramos esa solicitud.";

/* Consultas públicas (DNI, celular de quien llena) por conexión y por minuto. */
export const CENSUS_LOOKUPS_PER_MINUTE = 20;
export const CENSUS_LOOKUP_TOO_MANY_MESSAGE = "Demasiadas consultas seguidas. Espera un minuto y sigue escribiendo.";

/** Quien llena el formulario sin sesión: su nombre y celular, por si hay que llamarle. */
export interface ICensusSubmitter {
  name: string;
  phone: IPhone;
}

/** Lo que devuelve la búsqueda por celular de quien llena: el nombre con el que ya envió antes. */
export interface ICensusSubmitterLookup {
  name: string;
}

/** Una persona de la solicitud, tal como la escribió quien llenó el formulario. */
export interface ICensusMemberInput {
  person: IPersonInput & { details?: IUserProfileInput };
  /** Jefe(a) de **su** familia. */
  isHead: boolean;
  /** Respecto al jefe de su familia; solo cuando no es jefe. */
  relationship?: EFamilyRelationship;
  /**
   * A qué familia de la casa pertenece: 0 la primera, 1 la segunda… En una vivienda pueden vivir
   * varias familias, cada una con su jefe(a). Sin el dato (solicitudes viejas), la primera.
   */
  family?: number;
  /** Solo en el jefe(a): los medios de vida de su familia. */
  livelihood?: IFamilyLivelihood;
}

/* Familias por vivienda en una solicitud: de sobra para una casa. */
export const CENSUS_FAMILIES_MAX = 5;
export const CENSUS_FAMILY_INVALID_MESSAGE = `Una vivienda puede tener hasta ${CENSUS_FAMILIES_MAX} familias.`;
export const CENSUS_FAMILY_ONE_HEAD_MESSAGE = "Cada familia tiene un solo jefe(a) de hogar.";

/** La familia de una persona de la solicitud (0 si no la trae). */
export const familyIndexOf = (member: Pick<ICensusMemberInput, "family">): number => member.family ?? 0;

/** Lo que manda el formulario público. */
export interface ICensusSubmissionInput {
  dwelling: IDwellingInput & { neighborhoodId: string };
  members: ICensusMemberInput[];
  /** Solo si el jefe de la primera familia no tiene celular. */
  contact: IFamilyContact | null;
  /** Quien llenó el formulario. `null` si tiene sesión: el servidor ya sabe quién es. */
  submitter: ICensusSubmitter | null;
  /** Token de Cloudflare Turnstile, si el captcha está activo. */
  captchaToken?: string;
}

/** Fila de la lista de solicitudes. */
export interface ICensusSubmissionResource {
  id: string;
  status: ECensusSubmissionStatus;
  neighborhood: Pick<INeighborhood, "id" | "name">;
  /** Nombre del jefe, o de la primera persona. */
  headName: string;
  memberCount: number;
  submitterName: string;
  /** Cuánto de la ficha está lleno y qué falta (Thony, 2026-12-13); no frena la aprobación. */
  completeness: ICompleteness;
  createdAt: string;
}

const SUBMISSION_REFERENCE_LENGTH = 6;

/**
 * El código corto de una solicitud («S-4F2A9C»), que aún no tiene código de vivienda: va en el
 * mensaje que se le manda a la familia para saber a cuál responden (Thony, 2026-12-01). Sale del
 * final del id: el inicio de un uuidv7 es la hora y se repite entre solicitudes del mismo día.
 */
export const submissionReferenceOf = (id: string): string =>
  `S-${id.replace(/-/g, "").slice(-SUBMISSION_REFERENCE_LENGTH).toUpperCase()}`;

/** Una persona de la solicitud que ya está registrada (por su DNI): al aprobar se vincula y se actualiza. */
export interface ICensusMemberMatch {
  userId: string;
  label: string;
  /** Ya integra una familia: no se puede vincular otra vez. */
  dwellingCode: string | null;
}

/**
 * Una persona ya registrada que puede ser alguien de la solicitud (ítem 17 del plan): por nombre
 * («Marcos Garrido», registrado al venderle un bingo, y «Marcos Edmundo Garrido Yarlequé» del
 * censo) o por tener el mismo celular. El admin decide si es la misma (se actualiza con lo de la
 * solicitud) u otra (se crea).
 */
export interface ICensusMemberCandidate {
  userId: string;
  label: string;
  /** Su celular, ya con formato; `null` si no tiene. */
  phone: string | null;
  /** Su DNI; `null` si no tiene. */
  documentNumber: string | null;
  /** Tiene el mismo celular que el de la solicitud: casi seguro es la misma. */
  isSamePhone: boolean;
  /** Ya integra una familia: no se puede elegir. */
  dwellingCode: string | null;
}

export interface ICensusSubmissionDetailResource extends ICensusSubmissionResource {
  payload: Omit<ICensusSubmissionInput, "captchaToken">;
  /** Por posición de `payload.members`: quién ya existe con ese DNI. */
  matches: (ICensusMemberMatch | null)[];
  /** Por posición de `payload.members`: parecidos sin DNI (vacío si ya coincide por DNI). */
  candidates: ICensusMemberCandidate[][];
  /** Quien llenó el formulario: su celular, para escribirle si falta algo. */
  submitterPhone: IPhone | null;
  rejectReason: string | null;
  reviewedAt: string | null;
  /** La vivienda creada al aprobar. */
  dwellingId: string | null;
  /** Quién la envió, la puso en revisión, la rechazó o la aprobó, y cuándo. */
  history: ICensusEventResource[];
}

/**
 * Una solicitud abierta (pendiente o en revisión) para sus fichas descargables (Thony,
 * 2026-12-09): las aprobadas ya salen en las fichas de viviendas.
 */
export interface ICensusSubmissionSheetResource {
  id: string;
  status: ECensusSubmissionStatus;
  payload: Omit<ICensusSubmissionInput, "captchaToken">;
  submitterName: string;
  submitterPhone: IPhone | null;
  hasPhotos: boolean;
  createdAt: string;
}

/*
  Al aprobar, una persona cuyo DNI ya existe se vincula siempre (el DNI es único: no puede haber
  otra con el mismo) y se actualiza con lo de la solicitud. Si ya integra otra vivienda, la
  aprobación se frena y lo dice.
*/
export const censusMemberTakenMessage = (name: string, dwellingCode: string) =>
  `«${name}» ya integra la vivienda ${dwellingCode}. Quítala de allá o corrige su DNI antes de aprobar.`;

export interface ICensusRejectInput {
  reason: string;
}

/** Hasta cuántos parecidos se muestran por persona. */
export const CENSUS_CANDIDATES_MAX = 3;

/**
 * Lo que decide el admin al aprobar. Por posición de `payload.members`: el id del parecido que
 * es la misma persona (se completan sus datos) o `null` para crear una nueva.
 */
export interface ICensusApproveInput {
  mergeUserIds: (string | null)[];
}

export const CENSUS_MERGE_INVALID_MESSAGE = "Esa persona ya no coincide. Recarga la solicitud y vuelve a elegir.";
export const CENSUS_MERGE_DUPLICATE_MESSAGE = "Elegiste a la misma persona para dos integrantes.";
export const CENSUS_REPEATED_DOCUMENT_MESSAGE =
  "Dos personas de la solicitud tienen el mismo DNI. Recházala y pide que la envíen corregida.";
export const CENSUS_REPEATED_PHONE_MESSAGE =
  "Dos personas de la solicitud tienen el mismo celular. Recházala y pide que la envíen corregida.";
