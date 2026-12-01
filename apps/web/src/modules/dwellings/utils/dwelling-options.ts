import {
  dwellingStatusLabels,
  floorMaterialLabels,
  roofMaterialLabels,
  wallMaterialLabels,
} from "@juveco/shared/dwellings";

import type { IButtonGroupOption } from "@/common/components/button-group";
import type { IOption } from "@/common/components/select";

/**
 * Las listas de la vivienda para los selects, compartidas por el formulario del panel y el
 * público. Paredes, techo y piso son las del censo del INEI (ficha de empadronamiento, 2026-12-01).
 */

const optionsOf = (labels: Record<string, string>): IOption[] =>
  Object.entries(labels).map(([value, label]) => ({ value, label }));

export const STATUS_OPTIONS: IOption[] = optionsOf(dwellingStatusLabels);
export const WALL_MATERIAL_OPTIONS: IOption[] = optionsOf(wallMaterialLabels);
export const ROOF_MATERIAL_OPTIONS: IOption[] = optionsOf(roofMaterialLabels);
export const FLOOR_MATERIAL_OPTIONS: IOption[] = optionsOf(floorMaterialLabels);

export const WALL_MATERIAL_HELP = "Elige el material de las paredes. Si hay varios, el que más predomina.";
export const ROOF_MATERIAL_HELP = "Elige el material del techo. Si hay varios, el que más predomina.";
export const FLOOR_MATERIAL_HELP = "Elige el material del piso. Si hay varios, el que más predomina.";
export const ADDRESS_HELP = "Calle y número, manzana y lote, o una referencia para llegar. El punto exacto va en el mapa.";

/** «Vivienda propia» en el formulario: sin elegir (""), sí o no. */
export type TOwnership = "" | "yes" | "no";

export const OWNERSHIP_OPTIONS: IButtonGroupOption<TOwnership>[] = [
  { value: "yes", label: "Sí" },
  { value: "no", label: "No" },
];

export const ownershipOf = (isOwned: boolean | null | undefined): TOwnership =>
  isOwned === true ? "yes" : isOwned === false ? "no" : "";

export const isOwnedOf = (ownership: TOwnership): boolean | null =>
  ownership === "yes" ? true : ownership === "no" ? false : null;
