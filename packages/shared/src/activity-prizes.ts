/**
 * Premios de una actividad (acordado 2026-11-07). Un premio es **donado** (por una persona o,
 * desde 2026-12-14, por un negocio) o **comprado** (con su costo, que se resta de lo
 * recaudado en el balance). Los ganadores se ven después.
 *
 * Desde 2026-12-09 el donado se guarda como un aporte de la actividad y el comprado como una
 * compra; el formulario del premio sigue igual y el donante y el costo se leen de ahí.
 */
import type { IActivityItemPerson } from "./activity-items";
import type { IOrganizationSummary } from "./organizations";
import { fullName } from "./people";

export const EPrizeOrigin = {
  DONATED: "DONATED",
  PURCHASED: "PURCHASED",
} as const;

export type TPrizeOrigin = (typeof EPrizeOrigin)[keyof typeof EPrizeOrigin];

export const PRIZE_ORIGINS = Object.values(EPrizeOrigin) as [TPrizeOrigin, ...TPrizeOrigin[]];

export const prizeOriginLabels: Record<TPrizeOrigin, string> = {
  [EPrizeOrigin.DONATED]: "Donado",
  [EPrizeOrigin.PURCHASED]: "Comprado",
};

export const PRIZE_NAME_MAX_LENGTH = 80;

export const PRIZE_NAME_REQUIRED_MESSAGE = "Escribe el nombre del premio.";
export const PRIZE_NAME_LENGTH_MESSAGE = "El nombre va hasta 80 caracteres.";
export const PRIZE_ORIGIN_REQUIRED_MESSAGE = "Elige si fue donado o comprado.";
export const PRIZE_DONOR_REQUIRED_MESSAGE = "Elige quién lo donó.";
export const PRIZE_COST_REQUIRED_MESSAGE = "Escribe cuánto costó.";
export const PRIZE_ACTIVITY_PROJECT_MESSAGE = "Los premios se anotan en actividades de un proyecto.";
/** Un aporte o una compra que es de un premio se borra junto con el premio. */
export const PRIZE_SOURCE_DELETE_MESSAGE = "Es de un premio: bórralo desde Premios de su actividad.";

/**
 * Quién ganó el premio (acordado 2026-11-25): la cartilla ganadora y, de ella, su comprador.
 * Así el nombre no se escribe dos veces.
 */
export interface IPrizeWinner {
  itemId: string;
  serial: string;
  buyer: IActivityItemPerson;
}

/** Lo que se manda al marcar el ganador; `null` lo quita. */
export interface IPrizeWinnerInput {
  itemId: string | null;
}

export const PRIZE_WINNER_ITEM_NOT_FOUND_MESSAGE = "Esa cartilla no es de esta actividad.";

/** Un premio tal como lo devuelve la API. */
export interface IActivityPrizeResource {
  id: string;
  activityId: string;
  name: string;
  origin: TPrizeOrigin;
  /** Solo si es donado: la persona, o la encargada del negocio que lo donó. */
  donor: IActivityItemPerson | null;
  /** Solo si lo donó un negocio (Thony, 2026-12-14). */
  organization: IOrganizationSummary | null;
  /** Solo si es comprado; en soles con dos decimales. */
  cost: number | null;
  note: string | null;
  /** Vacío hasta que se sortea. */
  winner: IPrizeWinner | null;
  createdAt: string;
}

/**
 * Lo que se escribe al crear o editar un premio. Donado lleva `donorId` (una persona) u
 * `organizationId` (un negocio, que ya trae a su encargada); comprado, `cost`.
 */
export interface IActivityPrizeInput {
  name: string;
  origin: TPrizeOrigin;
  donorId: string | null;
  organizationId: string | null;
  cost: number | null;
  note: string | null;
}

/** Quién lo donó, para mostrarlo: el negocio si lo hay; si no, la persona. */
export const prizeDonorNameOf = (prize: Pick<IActivityPrizeResource, "donor" | "organization">): string | null =>
  prize.organization?.name ?? (prize.donor ? fullName(prize.donor) : null);
