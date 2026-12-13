/*
  A4 horizontal, como el formato. Cada familia empieza en una hoja nueva; si no entra en una, sigue
  en la siguiente sin cortar filas. La franja del título se imprime con su color (sin
  `print-color-adjust` el navegador quita los fondos). En pantalla se ven como hojas sobre fondo
  gris; la barra de arriba no se imprime. Lo usan las fichas de viviendas y las de solicitudes.
*/
export const CENSUS_SHEET_PRINT_CSS = `
@page {
  size: A4 landscape;
  margin: 10mm;
  /* Solo «Pág. 1» abajo a la derecha (Thony, 2026-12-13), en el margen: no le quita espacio a la ficha. */
  @bottom-right { content: "Pág. " counter(page); font: 8pt sans-serif; color: #555; }
}
@media print {
  html, body { background: #fff !important; }
  .census-sheet-page { break-before: page; box-shadow: none !important; margin: 0 !important; padding: 0 !important; border: 0 !important; }
  .census-sheet-page:first-child { break-before: auto; }
  .census-sheet-page tr { break-inside: avoid; }
  .census-sheet-title { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  /*
    Las evidencias de la vivienda juntas en una hoja: 190 mm de alto útil (210 − 2 × 10 de margen)
    menos el rótulo, en 2 filas de 3. Cada foto entera dentro de su celda, sin recortar.
  */
  .census-evidence-page { break-before: page; break-inside: avoid; margin: 0; }
  .census-evidence-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 4mm; }
  .census-evidence-cell { height: 86mm; display: flex; align-items: center; justify-content: center; }
  .census-evidence-image { max-width: 100%; max-height: 100%; object-fit: contain; }
}
`;

/**
 * En qué orden salen las fichas, arriba a la izquierda de cada hoja, en el margen (Thony,
 * 2026-12-13). `text` es nuestro, nunca lo que escribe alguien: va tal cual dentro del CSS.
 */
export const censusSheetOrderCss = (text: string): string => `
@page { @top-left { content: "${text}"; font: 8pt sans-serif; color: #555; } }
`;
