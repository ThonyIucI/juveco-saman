import { EDwellingStatus } from "@juveco/shared/dwellings";

/**
 * El color de cada estado cuando está elegido (opciones del formulario, badges del filtro): de
 * nada a grave. El texto va siempre: el color nunca es el único indicador.
 */
export const STATUS_SELECTED_CLASS: Record<EDwellingStatus, string> = {
  [EDwellingStatus.NONE]: "border-success bg-success/10 text-success",
  [EDwellingStatus.AFFECTED]: "border-yellow bg-yellow/15 text-foreground",
  [EDwellingStatus.SEVERELY_AFFECTED]: "border-orange bg-orange/15 text-foreground",
  [EDwellingStatus.UNINHABITABLE]: "border-destructive bg-destructive/10 text-destructive",
};

/** El color del pin en el mapa y en la leyenda (el SVG se pinta con `currentColor`). */
export const STATUS_PIN_CLASS: Record<EDwellingStatus, string> = {
  [EDwellingStatus.NONE]: "text-success",
  [EDwellingStatus.AFFECTED]: "text-yellow",
  [EDwellingStatus.SEVERELY_AFFECTED]: "text-orange",
  [EDwellingStatus.UNINHABITABLE]: "text-destructive",
};
