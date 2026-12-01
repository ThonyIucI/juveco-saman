import { FolderKanban, House, LayoutDashboard, PartyPopper, Users } from "lucide-react";
import type { ComponentType } from "react";

import { EUserRole, type TUserRole } from "@juveco/shared/roles";

/**
 * Las rutas se listan como literales y no como `string` porque el `to` de TanStack Router
 * está tipado: un enlace a una ruta inexistente tiene que romper el build, no la página.
 */
export type TNavPath = "/dashboard" | "/usuarios" | "/actividades" | "/proyectos" | "/viviendas";

export interface INavItem {
  to: TNavPath;
  label: string;
  /** Etiqueta corta para la barra inferior, donde no entra la larga. */
  shortLabel: string;
  icon: ComponentType<{ className?: string }>;
}

/** Un grupo del menú lateral, con sus módulos como submenú. */
export interface INavGroup {
  label: string;
  icon: ComponentType<{ className?: string }>;
  items: readonly INavItem[];
}

export type TSidebarEntry = INavItem | INavGroup;

export const isNavGroup = (entry: TSidebarEntry): entry is INavGroup => "items" in entry;

const DASHBOARD: INavItem = { to: "/dashboard", label: "Panel", shortLabel: "Panel", icon: LayoutDashboard };
const USERS: INavItem = { to: "/usuarios", label: "Usuarios", shortLabel: "Usuarios", icon: Users };
const PROJECTS: INavItem = { to: "/proyectos", label: "Proyectos", shortLabel: "Proyectos", icon: FolderKanban };
const DWELLINGS: INavItem = { to: "/viviendas", label: "Viviendas", shortLabel: "Viviendas", icon: House };
const ACTIVITIES: INavItem = {
  to: "/actividades",
  label: "Actividades",
  shortLabel: "Actividades",
  icon: PartyPopper,
};

/* Administrador y superadmin ven todo; dar acceso lo frena la pantalla (y el server). */
const APP_NAV: readonly INavItem[] = [DASHBOARD, PROJECTS, ACTIVITIES, DWELLINGS, USERS];

/* El brigadista (Defensa Civil) solo empadrona: viviendas y personas (acordado 2026-11-30). */
const BRIGADIST_NAV: readonly INavItem[] = [DWELLINGS, USERS];

/** Los enlaces de la sesión. Sin sesión, ninguno. */
export const navItemsForRole = (role: TUserRole | null): readonly INavItem[] => {
  if (!role) {
    return [];
  }
  return role === EUserRole.BRIGADIST ? BRIGADIST_NAV : APP_NAV;
};

/** La barra inferior (acceso rápido). Sin sesión, ninguno. */
export const quickAccessItemsForRole = (role: TUserRole | null): readonly INavItem[] => navItemsForRole(role);

/** El menú lateral. Sin sesión, nada. */
export const sidebarEntriesForRole = (role: TUserRole | null): readonly TSidebarEntry[] => navItemsForRole(role);

/** Adonde llega al entrar: el primer módulo que ve (Panel, o Viviendas para el brigadista). */
export const homePathForRole = (role: TUserRole): TNavPath => navItemsForRole(role)[0]?.to ?? DASHBOARD.to;

/**
 * Si el rol puede abrir esa pantalla. El brigadista solo entra a sus módulos (y a lo que cuelga
 * de ellos, como `/viviendas/solicitudes`); el resto, todo lo que el server le deje.
 */
export const canOpenPath = (role: TUserRole, pathname: string): boolean =>
  role !== EUserRole.BRIGADIST ||
  BRIGADIST_NAV.some(({ to }) => pathname === to || pathname.startsWith(`${to}/`));

/** Con sesión, todos tienen menú lateral: el layout le deja su espacio. */
export const hasSidebarForRole = (role: TUserRole | null): boolean =>
  sidebarEntriesForRole(role).length > 0;

/*
  Pantallas sin el encabezado, el menú lateral ni la barra inferior de la app: el login y las
  páginas públicas (inicio, campeonato, bingo), que traen los suyos.
*/
/* Las fichas de empadronamiento también: se imprimen sin el menú. */
const CHROMELESS_EXACT: readonly string[] = ["/", "/login", "/censo", "/privacidad", "/viviendas/fichas"];
const CHROMELESS_PREFIXES: readonly string[] = ["/campeonatos/", "/bingos/"];

export const isChromelessPath = (pathname: string): boolean =>
  CHROMELESS_EXACT.includes(pathname) || CHROMELESS_PREFIXES.some((prefix) => pathname.startsWith(prefix));
