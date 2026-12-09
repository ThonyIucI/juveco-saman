/**
 * Negocios e instituciones (acordado 2026-12-09). Se agregan desde la ficha de la persona
 * encargada, como en el POS se agrega la empresa a un cliente, o desde el aporte eligiendo a su
 * encargada. En un aporte se elige a la persona o al negocio, y el negocio ya trae a su encargada.
 */

export enum EOrganizationType {
  BUSINESS = "BUSINESS",
  INSTITUTION = "INSTITUTION",
}

export type TOrganizationType = `${EOrganizationType}`;

export const ORGANIZATION_TYPES = Object.values(EOrganizationType) as [TOrganizationType, ...TOrganizationType[]];

export const organizationTypeLabels: Record<TOrganizationType, string> = {
  [EOrganizationType.BUSINESS]: "Negocio",
  [EOrganizationType.INSTITUTION]: "Institución",
};

export const ORGANIZATION_NAME_MAX_LENGTH = 120;
export const ORGANIZATION_NOTE_MAX_LENGTH = 500;

export const ORGANIZATION_TYPE_REQUIRED_MESSAGE = "Elige si es un negocio o una institución.";
export const ORGANIZATION_NAME_REQUIRED_MESSAGE = "Escribe el nombre.";
export const ORGANIZATION_NAME_LENGTH_MESSAGE = `El nombre va hasta ${ORGANIZATION_NAME_MAX_LENGTH} caracteres.`;
export const ORGANIZATION_NOTE_LENGTH_MESSAGE = `La nota va hasta ${ORGANIZATION_NOTE_MAX_LENGTH} caracteres.`;
export const ORGANIZATION_NAME_TAKEN_MESSAGE = "Esta persona ya tiene un negocio con ese nombre.";

/** Lo mínimo para mostrarlo junto a un aporte. */
export interface IOrganizationSummary {
  id: string;
  type: TOrganizationType;
  name: string;
}

/** Un negocio tal como lo devuelve la API. */
export interface IOrganizationResource extends IOrganizationSummary {
  ownerUserId: string;
  note: string | null;
  createdAt: string;
}

/** Lo que se escribe al crear o editar. La encargada va en la ruta (`/users/:id/organizations`). */
export interface IOrganizationInput {
  type: TOrganizationType;
  name: string;
  note: string | null;
}
