/**
 * Rol de una persona en `users.role` (acordado 2026-11-07).
 *
 * - `USER`: cualquier persona registrada. No entra a la app.
 * - `BRIGADIST`: brigada de Defensa Civil (acordado 2026-11-30). Entra solo a Viviendas
 *   (padrón, mapa, solicitudes del censo, Excel) y a Usuarios. Puede crear, editar y borrar
 *   ahí, pero no ve proyectos ni actividades, ni da acceso a otros.
 * - `ADMIN`: un usuario al que el superadmin le dio acceso (correo y contraseña).
 * - `SUPERADMIN`: Thony. Además de todo lo de un administrador, da acceso a otros.
 */
export enum EUserRole {
  USER = "USER",
  BRIGADIST = "BRIGADIST",
  ADMIN = "ADMIN",
  SUPERADMIN = "SUPERADMIN",
}

export type TUserRole = `${EUserRole}`;

export const userRoleLabels: Record<TUserRole, string> = {
  [EUserRole.USER]: "Usuario",
  [EUserRole.BRIGADIST]: "Brigadista",
  [EUserRole.ADMIN]: "Administrador",
  [EUserRole.SUPERADMIN]: "Superadministrador",
};

/** Los roles que el superadmin puede dar desde la app; el superadmin no se asigna. */
export const ASSIGNABLE_ROLES = [EUserRole.ADMIN, EUserRole.BRIGADIST] as const;

export type TAssignableRole = (typeof ASSIGNABLE_ROLES)[number];

export const isAssignableRole = (role: string): role is TAssignableRole =>
  ASSIGNABLE_ROLES.some((assignable) => assignable === role);

/** Normaliza el rol que llega del backend; cae a USER (el menos privilegiado) si no coincide. */
export const parseUserRole = (value: string | null | undefined): TUserRole => {
  const isKnownRole = Object.values(EUserRole).some((role) => role === value);
  return isKnownRole ? (value as TUserRole) : EUserRole.USER;
};

/** Si el rol puede entrar a la app. */
export const canSignIn = (role: TUserRole): boolean => role !== EUserRole.USER;

export const POPULATED_CENTER_SCOPE_MESSAGE = "No tienes acceso a ese centro poblado.";
export const POPULATED_CENTERS_REQUIRED_MESSAGE = "Elige al menos un centro poblado.";

/**
 * Los centros poblados que ve quien entró (Thony, 2026-12-10): `null` es todos. Solo el
 * brigadista se limita, y sin ninguno marcado ve todos.
 */
export const populatedCenterScopeOf = (person: {
  role: TUserRole;
  populatedCenterIds: readonly string[];
}): readonly string[] | null =>
  person.role === EUserRole.BRIGADIST && person.populatedCenterIds.length > 0 ? person.populatedCenterIds : null;

/** Si el rol ve todo (proyectos, actividades, finanzas): administrador o superadmin. */
export const isAdminRole = (role: TUserRole): boolean =>
  role === EUserRole.ADMIN || role === EUserRole.SUPERADMIN;
