/**
 * Insumos y materiales de un proyecto (acordado 2026-12-09). Por artículo: lo que se necesita, lo
 * que había (sobrante de la gestión pasada), lo donado en aportes, lo comprado y lo que falta.
 * Las compras van como boletas: fecha, quién compró y líneas con artículo, cantidad y precio
 * unitario. Su total se resta del balance del proyecto o, si es de una actividad, de esa actividad.
 *
 * Los artículos de Servicios («Mano de obra») no entran en la lista: no se cuentan.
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
export const SUPPLY_SERVICE_MESSAGE = "Los servicios no van en insumos y materiales.";
export const PURCHASE_ACTIVITY_INVALID_MESSAGE = "Esa actividad no es de este proyecto.";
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
  donatedQuantity: number;
  purchasedQuantity: number;
  /** Lo que salió en soles por este artículo. */
  purchasedAmount: number;
  /** Lo que todavía falta; `null` si no se dijo cuánto se necesita. Nunca negativo. */
  missingQuantity: number | null;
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
  activity: { id: string; name: string } | null;
  /** «2026-12-09». */
  purchasedOn: string;
  purchasedBy: IActivityItemPerson;
  note: string | null;
  lines: IPurchaseLineResource[];
  total: number;
}

/** Todo lo de la pestaña Insumos, en una sola respuesta. */
export interface IProjectSupplies {
  rows: ISupplyRow[];
  purchases: IPurchaseResource[];
}

export interface ISupplyInput {
  articleId: string;
  neededQuantity: number;
  initialQuantity: number;
}

export interface IPurchaseLineInput {
  articleId: string;
  quantity: number;
  unitPrice: number;
}

/** Al editar, las líneas llegan completas y reemplazan a las anteriores. */
export interface IPurchaseInput {
  activityId: string | null;
  purchasedOn: string;
  purchasedById: string;
  note: string | null;
  lines: IPurchaseLineInput[];
}

/** Lo que falta: lo necesitado menos lo que había, lo donado y lo comprado. Nunca negativo. */
export const missingOf = (needed: number, initial: number, donated: number, purchased: number): number =>
  Math.max(0, Math.round((needed - initial - donated - purchased) * 100) / 100);
