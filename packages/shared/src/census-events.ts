/**
 * El registro de movimientos del censo (Thony, 2026-12-13): una fila por cada cambio, con quién y
 * cuándo, para la solicitud y para la vivienda. Un estado nuevo (enviada a la municipalidad,
 * atendida) es solo un valor más acá: no hay que crear tablas ni campos.
 *
 * - `SUBMITTED`: se envió la solicitud (con sesión o desde afuera).
 * - `IN_REVIEW`: se le mandó a la familia el mensaje para que confirme sus datos.
 * - `REJECTED` / `APPROVED`: se revisó la solicitud; al aprobar nace la vivienda.
 * - `REGISTERED`: la vivienda se registró directo en el panel, sin solicitud.
 */
export enum ECensusEventType {
  SUBMITTED = "SUBMITTED",
  IN_REVIEW = "IN_REVIEW",
  REJECTED = "REJECTED",
  APPROVED = "APPROVED",
  REGISTERED = "REGISTERED",
}

/** «Aprobado por»: la etiqueta de quién hizo cada movimiento. */
export const censusEventActorLabels: Record<ECensusEventType, string> = {
  [ECensusEventType.SUBMITTED]: "Llenado por",
  [ECensusEventType.IN_REVIEW]: "Puesto en revisión por",
  [ECensusEventType.REJECTED]: "Rechazado por",
  [ECensusEventType.APPROVED]: "Aprobado por",
  [ECensusEventType.REGISTERED]: "Registrado por",
};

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
