/**
 * El registro de movimientos del censo (Thony, 2026-12-13): una fila por cada cambio, con quién y
 * cuándo, para la solicitud y para la vivienda. Un estado nuevo (enviada a la municipalidad,
 * atendida) es solo un valor más acá: no hay que crear tablas ni campos.
 *
 * - `SUBMITTED`: se envió la solicitud (con sesión o desde afuera).
 * - `IN_REVIEW`: se le mandó a la familia el mensaje para que confirme sus datos.
 * - `REJECTED` / `APPROVED`: se revisó la solicitud; al aprobar nace la vivienda.
 * - `REGISTERED`: la vivienda se registró directo en el panel, sin solicitud.
 * - `SENT` / `ATTENDED`: el seguimiento con la municipalidad (Thony, 2026-12-13). Se puede volver a
 *   enviar: cuenta el último. «Sin enviar» no se marca: es no tener ninguno.
 */
export enum ECensusEventType {
  SUBMITTED = "SUBMITTED",
  IN_REVIEW = "IN_REVIEW",
  REJECTED = "REJECTED",
  APPROVED = "APPROVED",
  REGISTERED = "REGISTERED",
  SENT = "SENT",
  ATTENDED = "ATTENDED",
}

/** «Aprobado por»: la etiqueta de quién hizo cada movimiento. */
export const censusEventActorLabels: Record<ECensusEventType, string> = {
  [ECensusEventType.SUBMITTED]: "Llenado por",
  [ECensusEventType.IN_REVIEW]: "Puesto en revisión por",
  [ECensusEventType.REJECTED]: "Rechazado por",
  [ECensusEventType.APPROVED]: "Aprobado por",
  [ECensusEventType.REGISTERED]: "Registrado por",
  [ECensusEventType.SENT]: "Enviado a la municipalidad por",
  [ECensusEventType.ATTENDED]: "Atendido por",
};

/** Dónde va la vivienda con la municipalidad. */
export enum EFollowUpStatus {
  NOT_SENT = "NOT_SENT",
  SENT = "SENT",
  ATTENDED = "ATTENDED",
}

export const followUpStatusLabels: Record<EFollowUpStatus, string> = {
  [EFollowUpStatus.NOT_SENT]: "Sin enviar",
  [EFollowUpStatus.SENT]: "Enviada a la municipalidad",
  [EFollowUpStatus.ATTENDED]: "Atendida",
};

/** Los movimientos que se marcan a mano desde la lista de viviendas. */
export type TFollowUpEventType = ECensusEventType.SENT | ECensusEventType.ATTENDED;

export const FOLLOW_UP_EVENT_TYPES: readonly TFollowUpEventType[] = [ECensusEventType.SENT, ECensusEventType.ATTENDED];

/* Cuántas viviendas se marcan de una vez: el pueblo más grande entra de sobra. */
export const FOLLOW_UP_BATCH_MAX = 500;
export const FOLLOW_UP_EMPTY_MESSAGE = "Elige al menos una vivienda.";
export const FOLLOW_UP_TOO_MANY_MESSAGE = `Se marcan hasta ${FOLLOW_UP_BATCH_MAX} viviendas a la vez.`;
export const FOLLOW_UP_TYPE_INVALID_MESSAGE = "Elige si se envió o se atendió.";
export const FOLLOW_UP_NOT_FOUND_MESSAGE = "Alguna de esas viviendas ya no existe: recarga la lista.";

/** El último envío o atención de la historia; sin ninguno, «Sin enviar». */
export const followUpStatusOf = (history: readonly ICensusEventResource[]): EFollowUpStatus => {
  const last = [...history].reverse().find((event) => FOLLOW_UP_EVENT_TYPES.some((type) => type === event.type));
  if (!last) {
    return EFollowUpStatus.NOT_SENT;
  }
  return last.type === ECensusEventType.ATTENDED ? EFollowUpStatus.ATTENDED : EFollowUpStatus.SENT;
};

/** Lo que manda la lista para marcar varias viviendas de una vez. */
export interface IFollowUpInput {
  dwellingIds: string[];
  type: TFollowUpEventType;
}

export interface ICensusEventResource {
  id: string;
  type: ECensusEventType;
  /** Quién lo hizo. Desde afuera, el nombre que escribió en el formulario; `null` si no se sabe. */
  actorName: string | null;
  /** Lo envió alguien sin sesión, desde el formulario público. */
  isPublic: boolean;
  /** El motivo, en un rechazo. */
  note: string | null;
  createdAt: string;
}
