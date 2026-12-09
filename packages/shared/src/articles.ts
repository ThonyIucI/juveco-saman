/**
 * Catálogo de artículos (acordado 2026-12-09), compartido por aportes y compras: así lo donado
 * y lo comprado se suman. Se crean al escribirlos en una línea, sin página aparte. El trabajo o
 * lo inmaterial («Mano de obra», «Préstamo de ollas») va en Servicios: cuenta como aporte, pero
 * no en el balance ni en insumos.
 */

export enum EArticleCategory {
  FOOD = "FOOD",
  DISPOSABLES = "DISPOSABLES",
  TOYS = "TOYS",
  MATERIALS = "MATERIALS",
  SERVICES = "SERVICES",
  OTHER = "OTHER",
}

export type TArticleCategory = `${EArticleCategory}`;

export const ARTICLE_CATEGORIES = Object.values(EArticleCategory) as [TArticleCategory, ...TArticleCategory[]];

export const articleCategoryLabels: Record<TArticleCategory, string> = {
  [EArticleCategory.FOOD]: "Alimentos",
  [EArticleCategory.DISPOSABLES]: "Descartables",
  [EArticleCategory.TOYS]: "Juguetes",
  [EArticleCategory.MATERIALS]: "Materiales",
  [EArticleCategory.SERVICES]: "Servicios",
  [EArticleCategory.OTHER]: "Otros",
};

export enum EArticleUnit {
  UNIT = "UNIT",
  DOZEN = "DOZEN",
  KG = "KG",
  LITER = "LITER",
  CAN = "CAN",
  BOX = "BOX",
  PACK = "PACK",
  SERVICE = "SERVICE",
}

export type TArticleUnit = `${EArticleUnit}`;

export const ARTICLE_UNITS = Object.values(EArticleUnit) as [TArticleUnit, ...TArticleUnit[]];

/** Cómo se lee la unidad junto a la cantidad: «1 lata», «3 latas». */
export const articleUnitLabels: Record<TArticleUnit, { singular: string; plural: string }> = {
  [EArticleUnit.UNIT]: { singular: "unidad", plural: "unidades" },
  [EArticleUnit.DOZEN]: { singular: "docena", plural: "docenas" },
  [EArticleUnit.KG]: { singular: "kg", plural: "kg" },
  [EArticleUnit.LITER]: { singular: "litro", plural: "litros" },
  [EArticleUnit.CAN]: { singular: "tarro", plural: "tarros" },
  [EArticleUnit.BOX]: { singular: "caja", plural: "cajas" },
  [EArticleUnit.PACK]: { singular: "paquete", plural: "paquetes" },
  [EArticleUnit.SERVICE]: { singular: "servicio", plural: "servicios" },
};

export const ARTICLE_NAME_MAX_LENGTH = 120;

export const ARTICLE_NAME_REQUIRED_MESSAGE = "Escribe el nombre del artículo.";
export const ARTICLE_NAME_LENGTH_MESSAGE = `El nombre va hasta ${ARTICLE_NAME_MAX_LENGTH} caracteres.`;
export const ARTICLE_CATEGORY_REQUIRED_MESSAGE = "Elige la categoría.";
export const ARTICLE_UNIT_REQUIRED_MESSAGE = "Elige la unidad.";
export const ARTICLE_NAME_TAKEN_MESSAGE = "Ya hay un artículo con ese nombre.";

/** «3 latas», «1.5 kg», «1 servicio». */
export const formatQuantity = (quantity: number, unit: TArticleUnit): string => {
  const labels = articleUnitLabels[unit];
  const amount = Number.isInteger(quantity) ? String(quantity) : quantity.toFixed(2).replace(/0$/, "");
  return `${amount} ${quantity === 1 ? labels.singular : labels.plural}`;
};

/** Un artículo tal como lo devuelve la API. */
export interface IArticleResource {
  id: string;
  name: string;
  category: TArticleCategory;
  unit: TArticleUnit;
  /** Cuántas líneas lo usan: al cambiar la unidad se avisa que se leerán distinto. */
  usageCount: number;
}

/** Lo que se escribe al crear o editar. */
export interface IArticleInput {
  name: string;
  category: TArticleCategory;
  unit: TArticleUnit;
}
