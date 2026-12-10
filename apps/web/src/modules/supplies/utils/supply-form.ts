import { INVALID_SOLES_MESSAGE, parseSoles, roundSoles, toSolesInput } from "@juveco/shared/money";
import {
  type IPurchaseInput,
  type IPurchaseResource,
  type ISupplyInput,
  type ISupplyRow,
  PURCHASE_BUYER_MESSAGE,
  PURCHASE_DATE_MESSAGE,
  PURCHASE_LINES_REQUIRED_MESSAGE,
  PURCHASE_NOTE_LENGTH_MESSAGE,
  PURCHASE_NOTE_MAX_LENGTH,
  PURCHASE_QUANTITY_MESSAGE,
  SUPPLY_ARTICLE_REQUIRED_MESSAGE,
  SUPPLY_INITIAL_MESSAGE,
  SUPPLY_NEEDED_MESSAGE,
} from "@juveco/shared/supplies";
import z from "zod";

import { parseQuantity } from "@/modules/contributions/utils/contribution-form";

/* «0», «1,5»: lo que había puede ser cero. */
const parseInitial = (input: string): number | null => (input.trim() === "" || input.trim() === "0" ? 0 : parseQuantity(input));

/* El costo estimado es opcional: vacío, sin costo. */
const parseOptionalSoles = (input: string): number | null => (input.trim() === "" ? null : parseSoles(input));

/* ---------- Fila del presupuesto ---------- */

export const supplyFormSchema = z.object({
  articleId: z.string().min(1, SUPPLY_ARTICLE_REQUIRED_MESSAGE),
  neededQuantity: z.string().refine((value) => parseQuantity(value) !== null, SUPPLY_NEEDED_MESSAGE),
  initialQuantity: z.string().refine((value) => parseInitial(value) !== null, SUPPLY_INITIAL_MESSAGE),
  estimatedUnitPrice: z
    .string()
    .refine((value) => value.trim() === "" || parseSoles(value) !== null, INVALID_SOLES_MESSAGE),
});

export type TSupplyFormValues = z.input<typeof supplyFormSchema>;

export const buildSupplyDefaults = (row?: ISupplyRow): TSupplyFormValues => ({
  articleId: row?.article.id ?? "",
  neededQuantity: row?.neededQuantity ? String(row.neededQuantity) : "",
  initialQuantity: row?.initialQuantity ? String(row.initialQuantity) : "",
  estimatedUnitPrice: row?.estimatedUnitPrice ? toSolesInput(row.estimatedUnitPrice) : "",
});

export const toSupplyPayload = (value: TSupplyFormValues): ISupplyInput => ({
  articleId: value.articleId,
  neededQuantity: parseQuantity(value.neededQuantity) ?? 0,
  initialQuantity: parseInitial(value.initialQuantity) ?? 0,
  estimatedUnitPrice: parseOptionalSoles(value.estimatedUnitPrice),
});

/* ---------- Compra (boleta) ---------- */

export interface IPurchaseLineDraft {
  /** Solo para la `key` de React. */
  key: string;
  articleId: string;
  quantity: string;
  unitPrice: string;
}

const purchaseLineSchema = z.object({
  key: z.string(),
  articleId: z.string().min(1, SUPPLY_ARTICLE_REQUIRED_MESSAGE),
  quantity: z.string().refine((value) => parseQuantity(value) !== null, PURCHASE_QUANTITY_MESSAGE),
  unitPrice: z.string().refine((value) => parseSoles(value) !== null, INVALID_SOLES_MESSAGE),
});

export const purchaseFormSchema = z.object({
  purchasedOn: z.string().min(1, PURCHASE_DATE_MESSAGE),
  purchasedById: z.string().min(1, PURCHASE_BUYER_MESSAGE),
  note: z.string().max(PURCHASE_NOTE_MAX_LENGTH, PURCHASE_NOTE_LENGTH_MESSAGE),
  lines: z.array(purchaseLineSchema).min(1, PURCHASE_LINES_REQUIRED_MESSAGE),
});

export type TPurchaseFormValues = z.input<typeof purchaseFormSchema>;

let draftCounter = 0;
const nextKey = () => {
  draftCounter += 1;
  return `purchase-line-${draftCounter}`;
};

export const newPurchaseLine = (): IPurchaseLineDraft => ({ key: nextKey(), articleId: "", quantity: "", unitPrice: "" });

/** Una compra nueva: hoy, la compró quien la anota y con una línea vacía lista para llenar. */
export const buildPurchaseDefaults = (
  purchase: IPurchaseResource | undefined,
  today: string,
  currentUserId: string,
): TPurchaseFormValues => ({
  purchasedOn: purchase?.purchasedOn ?? today,
  purchasedById: purchase?.purchasedBy.id ?? currentUserId,
  note: purchase?.note ?? "",
  lines: purchase
    ? purchase.lines.map((line) => ({
        key: nextKey(),
        articleId: line.article.id,
        quantity: String(line.quantity),
        unitPrice: toSolesInput(line.unitPrice),
      }))
    : [newPurchaseLine()],
});

/** Lo de una línea mientras se escribe; `null` si falta la cantidad o el precio. */
export const lineAmountOf = (line: Pick<IPurchaseLineDraft, "quantity" | "unitPrice">): number | null => {
  const quantity = parseQuantity(line.quantity);
  const unitPrice = parseSoles(line.unitPrice);
  return quantity === null || unitPrice === null ? null : roundSoles(quantity * unitPrice);
};

export const toPurchasePayload = (value: TPurchaseFormValues): IPurchaseInput => ({
  purchasedOn: value.purchasedOn,
  purchasedById: value.purchasedById,
  note: value.note.trim() || null,
  lines: value.lines.map((line) => ({
    articleId: line.articleId,
    quantity: parseQuantity(line.quantity) ?? 0,
    unitPrice: parseSoles(line.unitPrice) ?? 0,
  })),
});
