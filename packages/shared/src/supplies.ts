/**
 * Presupuesto del evento (acordado 2026-12-09). Por artículo o servicio: lo que se necesita, lo
 * que había (sobrante de la gestión pasada), lo donado en aportes, lo comprado, lo que falta y,
 * si se anotó un costo unitario estimado, lo que falta gastar. Solo cuenta el evento: lo donado o
 * comprado para una actividad queda en esa actividad.
 *
 * Las compras van como boletas: fecha, quién compró y líneas con artículo, cantidad y precio
 * unitario. Las del evento se restan del balance del proyecto; las de una actividad, de esa
 * actividad, y se anotan desde su resumen.
 */
import type { IActivityItemPerson } from "./activity-items";
import type { IContributionArticle } from "./contributions";

export const PURCHASE_NOTE_MAX_LENGTH = 500;
/* Una boleta no trae cientos de cosas: es un tope contra pegados por error. */
export const PURCHASE_MAX_LINES = 50;

export const SUPPLY_ARTICLE_REQUIRED_MESSAGE = "Elige el artículo.";
export const SUPPLY_NEEDED_MESSAGE = "Escribe cuánto se necesita, mayor a cero.";
export const SUPPLY_INITIAL_MESSAGE = "Escribe lo que había, cero o más.";
export const SUPPLY_TAKEN_MESSAGE = "Ese artículo ya está en la lista: edítalo ahí.";
export const PURCHASE_ACTIVITY_PROJECT_MESSAGE = "Las compras se anotan en actividades de un proyecto.";
export const PURCHASE_DATE_MESSAGE = "Elige cuándo se compró.";
export const PURCHASE_BUYER_MESSAGE = "Elige a un integrante de la directiva.";
export const PURCHASE_LINES_REQUIRED_MESSAGE = "Anota al menos una cosa comprada.";
export const PURCHASE_LINES_LENGTH_MESSAGE = `Una compra va hasta ${PURCHASE_MAX_LINES} líneas.`;
export const PURCHASE_QUANTITY_MESSAGE = "Escribe una cantidad mayor a cero.";
export const PURCHASE_NOTE_LENGTH_MESSAGE = `La nota va hasta ${PURCHASE_NOTE_MAX_LENGTH} caracteres.`;
export const PURCHASE_ARTICLE_NOT_FOUND_MESSAGE = "No encontramos ese artículo.";

/** Una fila de la lista: un artículo con todo lo que se sabe de él en el proyecto. */
export interface ISupplyRow {
  article: IContributionArticle;
  /** `null` si el artículo no se puso en la lista y solo llegó donado o comprado. */
  supplyId: string | null;
  neededQuantity: number | null;
  initialQuantity: number;
  /** Costo unitario estimado en soles; `null` si no se anotó. */
  estimatedUnitPrice: number | null;
  donatedQuantity: number;
  purchasedQuantity: number;
  /** Lo que salió en soles por este artículo. */
  purchasedAmount: number;
  /** Lo que todavía falta; `null` si no se dijo cuánto se necesita. Nunca negativo. */
  missingQuantity: number | null;
  /** Lo que falta × el costo estimado; `null` si falta alguno de los dos. */
  remainingAmount: number | null;
}

/** Los totales del presupuesto, en soles. */
export interface ISupplyTotals {
  /** Lo necesitado × el costo estimado, solo de lo que tiene costo. */
  estimated: number;
  /** Todo lo comprado para el evento. */
  spent: number;
  /** Lo que falta gastar según los costos estimados. */
  remaining: number;
}

export interface IPurchaseLineResource {
  id: string;
  article: IContributionArticle;
  quantity: number;
  unitPrice: number;
  /** `quantity × unitPrice`, redondeado a céntimo. */
  amount: number;
}

/** Una compra (boleta) tal como la devuelve la API. */
export interface IPurchaseResource {
  id: string;
  projectId: string;
  /** «2026-12-09». */
  purchasedOn: string;
  purchasedBy: IActivityItemPerson;
  note: string | null;
  lines: IPurchaseLineResource[];
  total: number;
}

/** Todo lo de la pestaña Presupuesto, en una sola respuesta. Solo el evento. */
export interface IProjectSupplies {
  rows: ISupplyRow[];
  totals: ISupplyTotals;
  purchases: IPurchaseResource[];
}

export interface ISupplyInput {
  articleId: string;
  neededQuantity: number;
  initialQuantity: number;
  estimatedUnitPrice: number | null;
}

export interface IPurchaseLineInput {
  articleId: string;
  quantity: number;
  unitPrice: number;
}

/**
 * Al editar, las líneas llegan completas y reemplazan a las anteriores. Si es del evento o de una
 * actividad lo dice la ruta, no el cuerpo.
 */
export interface IPurchaseInput {
  purchasedOn: string;
  purchasedById: string;
  note: string | null;
  lines: IPurchaseLineInput[];
}

/** Lo que falta: lo necesitado menos lo que había, lo donado y lo comprado. Nunca negativo. */
export const missingOf = (needed: number, initial: number, donated: number, purchased: number): number =>
  Math.max(0, Math.round((needed - initial - donated - purchased) * 100) / 100);

/** Cantidad × costo unitario, a céntimo; `null` si falta alguno de los dos. */
export const estimateOf = (quantity: number | null, unitPrice: number | null): number | null =>
  quantity === null || unitPrice === null ? null : Math.round(quantity * unitPrice * 100) / 100;
