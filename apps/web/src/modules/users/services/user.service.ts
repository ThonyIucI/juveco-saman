import type { IPersonInput } from "@juveco/shared/people";
import type { IDocumentLookupResource, IPersonMatchResource, IUserProfileInput } from "@juveco/shared/user-profiles";
import type { TAssignableRole } from "@juveco/shared/roles";
import type { IUserDetailResource, IUserResource } from "@juveco/shared/users";

import { apiRequest } from "@/lib/api";

/** Acceso al editar: con contraseña vacía (si ya tenía acceso) no se cambia; sin rol, tampoco. */
export interface IEditAccessPayload {
  email: string;
  password?: string;
  role?: TAssignableRole;
  /** Los pueblos del brigadista; vacío es todos. Sin él, no se tocan. */
  populatedCenterIds?: string[];
}

/** `access` solo el superadmin: `null` quita el acceso; sin `access`, no se toca. */
export type TUpdateUserPayload = Partial<IPersonInput> & {
  /** Los datos del censo, completos: reemplazan a los guardados. Sin `details`, no se tocan. */
  details?: IUserProfileInput;
  access?: IEditAccessPayload | null;
};

export interface IGrantAccessPayload {
  /** Administrador o brigadista; si no se manda, el server usa administrador. */
  role?: TAssignableRole;
  email: string;
  password: string;
  /** Los pueblos del brigadista; vacío es todos. */
  populatedCenterIds?: string[];
}

/** Alta de una persona; con `access` (solo superadmin) nace ya con su login. */
export interface ICreateUserPayload extends IPersonInput {
  details?: IUserProfileInput;
  access?: IGrantAccessPayload;
}

/** Todas las personas de Juveco. */
export const listUsersRequest = (signal?: AbortSignal) =>
  apiRequest<IUserResource[]>("/users", { signal });

/** Una persona con los datos del censo (la lista no los trae). */
export const getUserRequest = (id: string, signal?: AbortSignal) =>
  apiRequest<IUserDetailResource>(`/users/${id}`, { signal });

/**
 * Para buscar a alguien repetido: por DNI, por celular, o por nombres + apellido paterno (el
 * materno y la fecha de nacimiento, si se escribieron, afinan la búsqueda).
 */
export type TPersonMatchQuery =
  | { documentNumber: string; exceptId?: string }
  | { countryPrefix: string; phone: string; exceptId?: string }
  | {
      firstName: string;
      paternalLastName: string;
      maternalLastName?: string;
      birthDate?: string;
      exceptId?: string;
    };

export const findPersonMatchesRequest = (query: TPersonMatchQuery, signal?: AbortSignal) => {
  const entries = Object.entries(query).flatMap(([key, value]) => (value ? [[key, value]] : []));
  const params = new URLSearchParams(entries);
  return apiRequest<IPersonMatchResource[]>(`/users/matches?${params.toString()}`, { signal });
};

export const lookupDocumentRequest = (documentNumber: string, signal?: AbortSignal) =>
  apiRequest<IDocumentLookupResource | null>(
    `/users/document-lookup?${new URLSearchParams({ documentNumber }).toString()}`,
    { signal },
  );

export const createUserRequest = (payload: ICreateUserPayload) =>
  apiRequest<IUserResource>("/users", { method: "POST", body: payload });

export const updateUserRequest = (id: string, payload: TUpdateUserPayload) =>
  apiRequest<IUserResource>(`/users/${id}`, { method: "PATCH", body: payload });

export const deleteUserRequest = (id: string) =>
  apiRequest<{ id: string }>(`/users/${id}`, { method: "DELETE" });

/** Solo SUPERADMIN: le crea su login con el rol elegido. */
export const grantAccessRequest = (id: string, payload: IGrantAccessPayload) =>
  apiRequest<IUserResource>(`/users/${id}/access`, { method: "POST", body: payload });
