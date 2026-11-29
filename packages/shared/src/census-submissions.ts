import type { IDwellingInput } from "./dwellings";
import type { EFamilyRelationship, IFamilyContact } from "./families";
import type { INeighborhood } from "./neighborhoods";
import type { IPersonInput } from "./people";
import type { IPhone } from "./phones";
import type { IUserProfileInput } from "./user-profiles";

/**
 * Solicitudes de empadronamiento (decisión 11 del plan): lo que cualquiera envía desde el
 * formulario público. No toca usuarios ni viviendas hasta que un admin lo aprueba.
 */

export enum ECensusSubmissionStatus {
  PENDING = "PENDING",
  APPROVED = "APPROVED",
  REJECTED = "REJECTED",
}

export const censusSubmissionStatusLabels: Record<ECensusSubmissionStatus, string> = {
  [ECensusSubmissionStatus.PENDING]: "Pendiente",
  [ECensusSubmissionStatus.APPROVED]: "Aprobada",
  [ECensusSubmissionStatus.REJECTED]: "Rechazada",
};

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
  isHead: boolean;
  /** Respecto al jefe; solo cuando no es jefe. */
  relationship?: EFamilyRelationship;
}

/** Lo que manda el formulario público. */
export interface ICensusSubmissionInput {
  dwelling: IDwellingInput & { neighborhoodId: string };
  members: ICensusMemberInput[];
  /** Solo si el jefe no tiene celular. */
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
  createdAt: string;
}

/** Una persona de la solicitud que ya está registrada (por su DNI): al aprobar se vincula. */
export interface ICensusMemberMatch {
  userId: string;
  label: string;
  /** Ya integra una familia: no se puede vincular otra vez. */
  dwellingCode: string | null;
}

export interface ICensusSubmissionDetailResource extends ICensusSubmissionResource {
  payload: Omit<ICensusSubmissionInput, "captchaToken">;
  /** Por posición de `payload.members`: quién ya existe con ese DNI. */
  matches: (ICensusMemberMatch | null)[];
  rejectReason: string | null;
  reviewedAt: string | null;
  /** La vivienda creada al aprobar. */
  dwellingId: string | null;
}

/*
  Al aprobar, una persona cuyo DNI ya existe se vincula siempre (el DNI es único: no puede haber
  otra con el mismo). Si ya integra otra vivienda, la aprobación se frena y lo dice.
*/
export const censusMemberTakenMessage = (name: string, dwellingCode: string) =>
  `«${name}» ya integra la vivienda ${dwellingCode}. Quítala de allá o corrige su DNI antes de aprobar.`;

export interface ICensusRejectInput {
  reason: string;
}
