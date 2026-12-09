/**
 * Entregas del equipo (Thony, 2026-12-08), para cualquier actividad: cada integrante entrega lo
 * cobrado por Yape y en efectivo, sin la relación de compradores. **Lo que suma es el dinero.**
 * La cantidad que se llevó (cartillas, platos… según `activityItemLabels`) es opcional: con ella,
 * vendido = cantidad × precio y se ve lo que no cobró; sin ella, la cantidad sale del dinero ÷
 * precio y no hay faltante. Se guardan como ingresos de la actividad (`activity_incomes` con
 * quién entregó). Si una actividad tiene entregas, su venta en el balance y en los indicadores
 * sale de ellas, no de la lista de ítems.
 */
import type { IPersonName } from "./people";
import { roundSoles } from "./money";

/** Concepto con el que se guarda el ingreso; no se muestra en la lista de ingresos. */
export const DELIVERY_CONCEPT = "Entrega del equipo";

/** Tope de la cantidad por entrega: solo para cortar un número escrito mal. */
export const DELIVERY_MAX_ITEM_COUNT = 10000;

export const DELIVERY_PERSON_REQUIRED_MESSAGE = "Elige quién entregó.";
export const DELIVERY_ITEM_COUNT_MESSAGE = `Escribe cuántas se llevó: un número entero de 0 a ${DELIVERY_MAX_ITEM_COUNT}, o déjalo vacío.`;
export const DELIVERY_AMOUNT_MESSAGE = "Escribe un monto con hasta 2 decimales (por ejemplo, 7.50), o déjalo vacío.";
export const DELIVERY_EMPTY_MESSAGE = "Escribe cuánto entregó por Yape, en efectivo o los dos.";

export interface IDeliveryPerson extends IPersonName {
  id: string;
}

/** Una entrega tal como la devuelve la API. */
export interface IActivityDeliveryResource {
  id: string;
  activityId: string;
  deliveredBy: IDeliveryPerson;
  /** Las que se llevó; `null` si no se anotó. */
  itemCount: number | null;
  yapeAmount: number;
  cashAmount: number;
  /** Yape + efectivo. */
  amount: number;
  note: string | null;
  createdAt: string;
}

/** Lo que se escribe al crear o editar una entrega. */
export interface IActivityDeliveryInput {
  deliveredById: string;
  itemCount: number | null;
  yapeAmount: number;
  cashAmount: number;
  note: string | null;
}

/** Cuántas equivale un monto al precio de la actividad (redondeado); 0 si no tiene precio. */
export const itemsFromAmount = (amount: number, price: number): number =>
  price > 0 ? Math.round(amount / price) : 0;

/** Lo vendido de una entrega: cantidad × precio; sin cantidad, lo entregado. */
export const deliverySold = (itemCount: number | null, delivered: number, price: number): number =>
  itemCount === null ? roundSoles(delivered) : roundSoles(itemCount * price);
