import { todayInLima } from "@juveco/shared/dates";
import {
  EDwellingStatus,
  type IDwellingDetailResource,
  ageCountKeyOf,
  ageCountLabels,
  dwellingStatusLabels,
  floorMaterialText,
  ownershipText,
  roofMaterialText,
  wallMaterialText,
  waterSourceText,
} from "@juveco/shared/dwellings";
import {
  EFamilyRelationship,
  type IFamilyMemberResource,
  type IFamilyResource,
  familyRelationshipLabels,
  livelihoodLabels,
} from "@juveco/shared/families";
import {
  ADMINISTRATIVE_LOCATION,
  type INeighborhood,
  NEIGHBORHOODS,
  type TPopulatedCenterId,
  neighborhoodLabelOf,
  neighborhoodsOf,
  populatedCenterById,
} from "@juveco/shared/neighborhoods";
import { fullName } from "@juveco/shared/people";
import { type IPhone, formatInternationalPhone } from "@juveco/shared/phones";
import {
  EPersonalDamage,
  EUserCondition,
  disabilityLabelOf,
  genderLabels,
  personalDamageLabels,
  userConditionLabels,
} from "@juveco/shared/user-profiles";
import type { Borders, Cell, Fill, Workbook, Worksheet } from "exceljs";

import { downloadBlob } from "@/common/utils/image-files";
import { type ICensusEvent, formatEventTime, formatIsoDate } from "@/modules/dwellings/utils/census-event";

/*
  El padrón en Excel (slice 4; Thony, 2026-11-29), con el formato de los reportes de id-backend
  (`IdReportStyles`):
  - Fila 1 y columna A libres (márgenes). Título en Arial 16 negrita azul oscuro; debajo, la
    tablita etiqueta | valor y un separador grueso azul.
  - Cabecera de grupos con color y cabecera de columnas en blanco: Calibri negrita azul oscuro,
    centradas y en una línea. Cuerpo en Calibri 11, a la izquierda, centrado en vertical, con
    borde fino gris en cada celda. Sin cuadrícula.
  Los datos de la vivienda y de la familia van combinados sobre sus filas. Cada dato en su
  propia columna (la edad aparte de la fecha). Sin dato: «-».
*/

/* ---------- Formato (paleta y medidas de id-backend) ---------- */

const COLOR = {
  darkBlue: "FF002060",
  lightPink: "FFFED0E1",
  secondaryPink: "FFFFE5EE",
  lightBlue: "FFBDBDFF",
  skyBlue: "FFB8CCE4",
  white: "FFFFFFFF",
  gray: "FF404040",
} as const;

const BODY_FONT = { name: "Calibri", size: 11 } as const;
/* La columna A: solo margen. */
const MARGIN_COLUMN_WIDTH = 3;
const FIRST_COLUMN = 2;
const TITLE_ROW = 3;
const TITLE_ROW_HEIGHT = 24;
const TITLE_SPAN = 5;
const METADATA_START_ROW = 6;
/* Las cabeceras van en una línea: la columna mide al menos su título más este aire. */
const HEADER_WIDTH_PADDING = 4;

const NO_DATA = "-";
const YES = "Sí";
const NO_CONTACT = "Sin contacto";

const THIN_BORDER: Partial<Borders> = {
  top: { style: "thin", color: { argb: COLOR.gray } },
  left: { style: "thin", color: { argb: COLOR.gray } },
  bottom: { style: "thin", color: { argb: COLOR.gray } },
  right: { style: "thin", color: { argb: COLOR.gray } },
};

const solidFill = (argb: string): Fill => ({ type: "pattern", pattern: "solid", fgColor: { argb } });

/* ---------- Columnas ---------- */

interface IColumn {
  header: string;
  width: number;
  /** El DNI y los celulares, como texto: no pierden ceros ni se vuelven 9,87E+08. */
  isText?: boolean;
  isDate?: boolean;
}

interface IColumnGroup {
  label: string;
  color: string;
  columns: IColumn[];
}

const CONDITIONS = Object.values(EUserCondition);

const DWELLING_COLUMNS: IColumn[] = [
  /* Ancho también para las etiquetas de la tablita de arriba («Fecha de generación»). */
  { header: "Código", width: 21 },
  { header: "Estado", width: 14 },
  { header: "Vivienda propia", width: 10 },
  { header: "Dirección o referencia", width: 32 },
  { header: "Luz propia", width: 10 },
  { header: "Medidor", width: 13, isText: true },
  { header: "Paredes", width: 26 },
  { header: "Techo", width: 26 },
  { header: "Piso", width: 22 },
  { header: "Agua", width: 26 },
  { header: "Latitud", width: 12 },
  { header: "Longitud", width: 12 },
  { header: "Nota de la vivienda", width: 32 },
];

const FAMILY_COLUMNS: IColumn[] = [
  { header: "N.° de familia", width: 14 },
  { header: "Jefe(a) de la familia", width: 32 },
  { header: "Contacto de la familia", width: 32 },
  { header: "Celular de contacto", width: 22, isText: true },
  { header: "Fecha de empadronamiento", width: 14, isDate: true },
  { header: "Medios de vida", width: 26 },
  { header: "Tipo de actividad", width: 30 },
];

const PERSON_COLUMNS: IColumn[] = [
  { header: "Parentesco", width: 24 },
  { header: "Nombres", width: 24 },
  { header: "Apellido paterno", width: 20 },
  { header: "Apellido materno", width: 20 },
  { header: "DNI", width: 13, isText: true },
  { header: "Fecha de nacimiento", width: 20, isDate: true },
  { header: "Edad", width: 9 },
  { header: "Grupo de edad", width: 28 },
  { header: "Género", width: 13 },
  { header: "Celular", width: 20, isText: true },
  { header: "Daño personal", width: 16 },
];

/* Una columna «Sí» por condición y, después, el dato que pide la ficha de cada una. */
const CONDITION_COLUMNS: IColumn[] = [
  ...CONDITIONS.map((condition) => ({ header: userConditionLabels[condition], width: 14 })),
  { header: "Meses de gestación", width: 10 },
  { header: "Tipo de discapacidad", width: 20 },
  /* «Enfermedad crónica» ya es la columna «Sí» de la condición: esta dice cuál. */
  { header: "Tipo de enfermedad", width: 26 },
  { header: "Detalle de las condiciones", width: 40 },
];

const PEOPLE_GROUPS: IColumnGroup[] = [
  { label: "Vivienda", color: COLOR.lightPink, columns: DWELLING_COLUMNS },
  { label: "Familia", color: COLOR.skyBlue, columns: FAMILY_COLUMNS },
  { label: "Persona", color: COLOR.lightBlue, columns: PERSON_COLUMNS },
  { label: "Condiciones", color: COLOR.secondaryPink, columns: CONDITION_COLUMNS },
];

const PEOPLE_COLUMNS = PEOPLE_GROUPS.flatMap((group) => group.columns);
/* En columnas de la hoja (la A es margen). */
const FAMILY_FIRST_COLUMN = FIRST_COLUMN + DWELLING_COLUMNS.length;
const PERSON_FIRST_COLUMN = FAMILY_FIRST_COLUMN + FAMILY_COLUMNS.length;

const widthOf = (column: IColumn): number => Math.max(column.width, column.header.length + HEADER_WIDTH_PADDING);

/* ---------- Datos ---------- */

type TValue = string | number | Date | null | undefined;

const orDash = (value: TValue): string | number | Date =>
  value === null || value === undefined || value === "" ? NO_DATA : value;

const phoneText = (phone: IPhone | null): string | null =>
  phone ? formatInternationalPhone(phone.countryPrefix, phone.number) : null;

/* «AAAA-MM-DD» → fecha de Excel (a medianoche UTC, para que no se corra un día). */
const toExcelDate = (isoDate: string | null): Date | null => {
  if (!isoDate) {
    return null;
  }
  const [year, month, day] = isoDate.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
};

const headOf = (family: IFamilyResource): IFamilyMemberResource | undefined =>
  family.members.find((member) => member.relationship === EFamilyRelationship.HEAD);

interface IContactText {
  name: string;
  phone: string | null;
}

/*
  El de la propia familia: el jefe(a) si tiene celular; si no, el contacto que dejó; y si tampoco,
  el primer integrante con celular (ya vienen ordenados por jerarquía).
*/
const ownContactOf = (family: IFamilyResource): IContactText | null => {
  const head = headOf(family);
  if (head?.phone) {
    return { name: fullName(head), phone: phoneText(head.phone) };
  }
  if (family.contact) {
    return { name: family.contact.name, phone: phoneText(family.contact.phone) };
  }
  const withPhone = family.members.find((member) => member.phone);
  return withPhone?.phone ? { name: fullName(withPhone), phone: phoneText(withPhone.phone) } : null;
};

/*
  A quién avisar (Thony, 2026-12-14): primero alguien de la propia familia; si no, de otra familia
  de la casa (contactar a uno es contactar a todos); y al final, quien llenó la ficha. Igual que
  en las fichas de las solicitudes.
*/
const familyContactOf = (family: IFamilyResource, dwelling: IDwellingDetailResource): IContactText => {
  const fromHouse = ownContactOf(family) ?? dwelling.families.map(ownContactOf).find((contact) => contact !== null);
  if (fromHouse) {
    return fromHouse;
  }
  const { submitter } = dwelling;
  return submitter?.phone ? { name: submitter.name, phone: phoneText(submitter.phone) } : { name: NO_CONTACT, phone: null };
};

const dwellingValues = (dwelling: IDwellingDetailResource): TValue[] => [
  dwelling.code,
  dwellingStatusLabels[dwelling.status],
  ownershipText(dwelling.isOwned),
  dwelling.address,
  dwelling.hasElectricity ? "Sí" : "No",
  dwelling.meterNumber,
  wallMaterialText(dwelling.wallMaterial, dwelling.wallMaterialOther),
  roofMaterialText(dwelling.roofMaterial, dwelling.roofMaterialOther),
  floorMaterialText(dwelling.floorMaterial, dwelling.floorMaterialOther),
  waterSourceText(dwelling.waterSource, dwelling.waterSourceOther),
  dwelling.latitude,
  dwelling.longitude,
  dwelling.note,
];

const familyValues = (dwelling: IDwellingDetailResource, family: IFamilyResource | null, index: number): TValue[] => {
  if (!family) {
    return FAMILY_COLUMNS.map(() => null);
  }
  const head = headOf(family);
  const contact = familyContactOf(family, dwelling);
  return [
    index + 1,
    head ? fullName(head) : null,
    contact.name,
    contact.phone,
    /* El día en Lima de cuando se registró la familia. */
    toExcelDate(todayInLima(new Date(family.createdAt))),
    family.livelihoods.map((livelihood) => livelihoodLabels[livelihood]).join(", "),
    family.activityType,
  ];
};

const memberValues = (member: IFamilyMemberResource | null): TValue[] => {
  if (!member) {
    return [...PERSON_COLUMNS, ...CONDITION_COLUMNS].map(() => null);
  }
  return [
    familyRelationshipLabels[member.relationship],
    member.firstName,
    member.paternalLastName,
    member.maternalLastName,
    member.documentNumber,
    toExcelDate(member.birthDate),
    member.age,
    ageCountLabels[ageCountKeyOf(member.age)],
    member.gender ? genderLabels[member.gender] : null,
    phoneText(member.phone),
    member.personalDamage ? personalDamageLabels[member.personalDamage] : null,
    ...CONDITIONS.map((condition) => (member.conditions.includes(condition) ? YES : null)),
    member.gestationMonths,
    disabilityLabelOf(member),
    member.chronicIllness,
    member.conditionNote,
  ];
};

/* ---------- Bloques del formato ---------- */

const eachCell = (sheet: Worksheet, row: number, fromColumn: number, toColumn: number, apply: (cell: Cell) => void) => {
  for (let column = fromColumn; column <= toColumn; column += 1) {
    apply(sheet.getCell(row, column));
  }
};

/**
 * Título, tablita etiqueta | valor y separador. Devuelve la fila donde empiezan las cabeceras
 * (dejando una fila en blanco después del separador, como id-backend).
 */
const writeReportTop = (
  sheet: Worksheet,
  title: string,
  metadata: [string, string | number][],
  lastColumn: number,
): number => {
  sheet.getColumn(1).width = MARGIN_COLUMN_WIDTH;

  /* Una celda combinada no se desborda: el título necesita su ancho. */
  sheet.mergeCells(TITLE_ROW, FIRST_COLUMN, TITLE_ROW, FIRST_COLUMN + TITLE_SPAN - 1);
  const titleCell = sheet.getCell(TITLE_ROW, FIRST_COLUMN);
  titleCell.value = title;
  titleCell.font = { name: "Arial", size: 16, bold: true, color: { argb: COLOR.darkBlue } };
  titleCell.alignment = { horizontal: "left", vertical: "middle" };
  sheet.getRow(TITLE_ROW).height = TITLE_ROW_HEIGHT;

  metadata.forEach(([label, value], index) => {
    const row = METADATA_START_ROW + index;
    const labelCell = sheet.getCell(row, FIRST_COLUMN);
    labelCell.value = label;
    labelCell.font = { name: "Arial", size: 11, bold: true, color: { argb: COLOR.darkBlue } };
    labelCell.alignment = { horizontal: "left", vertical: "middle" };
    /* El valor en dos columnas: la fecha entra entera dentro de su borde. */
    sheet.mergeCells(row, FIRST_COLUMN + 1, row, FIRST_COLUMN + 2);
    const valueCell = sheet.getCell(row, FIRST_COLUMN + 1);
    valueCell.value = value;
    eachCell(sheet, row, FIRST_COLUMN + 1, FIRST_COLUMN + 2, (cell) => {
      cell.font = { name: "Arial", size: 11 };
      cell.alignment = { horizontal: "left", vertical: "middle" };
      cell.border = THIN_BORDER;
    });
  });

  const separatorRow = METADATA_START_ROW + metadata.length + 1;
  eachCell(sheet, separatorRow, FIRST_COLUMN, lastColumn, (cell) => {
    cell.border = { bottom: { style: "thick", color: { argb: COLOR.darkBlue } } };
  });
  return separatorRow + 2;
};

const styleHeaderCell = (cell: Cell, fillColor: string, size: number): void => {
  cell.fill = solidFill(fillColor);
  cell.font = { name: "Calibri", size, bold: true, color: { argb: COLOR.darkBlue } };
  cell.alignment = { horizontal: "center", vertical: "middle", wrapText: false };
  cell.border = THIN_BORDER;
};

/* La fila de grupos (combinada por grupo y con su color). */
const writeGroupHeader = (sheet: Worksheet, row: number, groups: IColumnGroup[]): void => {
  let column = FIRST_COLUMN;
  for (const group of groups) {
    const lastColumn = column + group.columns.length - 1;
    if (lastColumn > column) {
      sheet.mergeCells(row, column, row, lastColumn);
    }
    sheet.getCell(row, column).value = group.label;
    eachCell(sheet, row, column, lastColumn, (cell) => styleHeaderCell(cell, group.color, 12));
    column = lastColumn + 1;
  }
};

/* La fila con el nombre de cada columna; también fija su ancho y su formato. */
const writeColumnHeader = (sheet: Worksheet, row: number, columns: IColumn[], fillColor: string): void => {
  columns.forEach((column, index) => {
    const sheetColumn = sheet.getColumn(FIRST_COLUMN + index);
    sheetColumn.width = widthOf(column);
    if (column.isText) {
      sheetColumn.numFmt = "@";
    }
    if (column.isDate) {
      sheetColumn.numFmt = "dd/mm/yyyy";
    }
    const cell = sheet.getCell(row, FIRST_COLUMN + index);
    cell.value = column.header;
    styleHeaderCell(cell, fillColor, 11);
  });
};

/* Cuerpo: Calibri 11 a la izquierda, centrado en vertical (también lo combinado), con borde fino. */
const styleBodyRow = (sheet: Worksheet, row: number, lastColumn: number, isBold = false): void => {
  eachCell(sheet, row, FIRST_COLUMN, lastColumn, (cell) => {
    cell.font = { ...BODY_FONT, bold: isBold };
    cell.alignment = { horizontal: "left", vertical: "middle", wrapText: false };
    cell.border = THIN_BORDER;
  });
};

/* Sin cuadrícula; congela el margen y la primera columna (sin congelar filas, como id-backend). */
const finishSheet = (sheet: Worksheet): void => {
  sheet.views = [{ state: "frozen", xSplit: FIRST_COLUMN, ySplit: 0, showGridLines: false }];
};

const generatedAtText = (): string =>
  new Intl.DateTimeFormat("es-PE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: "America/Lima",
  }).format(new Date());

/* La cabecera de cada hoja: dónde queda, el evento (si se escribió) y cuándo se generó. */
const reportMetadataOf = (event: ICensusEvent): [string, string | number][] => [
  ["Departamento", ADMINISTRATIVE_LOCATION.department],
  ["Provincia", ADMINISTRATIVE_LOCATION.province],
  ["Distrito", ADMINISTRATIVE_LOCATION.district],
  ...(event.emergencyType ? [["Tipo de emergencia", event.emergencyType] as [string, string]] : []),
  ...(event.eventDate ? [["Día del evento", formatIsoDate(event.eventDate)] as [string, string]] : []),
  ...(event.eventTime ? [["Hora del evento", formatEventTime(event.eventTime)] as [string, string]] : []),
  ["Fecha de generación", generatedAtText()],
];

/* ---------- Hoja de un barrio ---------- */

/* Combina cada columna sobre varias filas; con una sola fila no hace falta. */
const mergeDown = (sheet: Worksheet, fromRow: number, toRow: number, fromColumn: number, toColumn: number): void => {
  if (toRow <= fromRow) {
    return;
  }
  for (let column = fromColumn; column <= toColumn; column += 1) {
    sheet.mergeCells(fromRow, column, toRow, column);
  }
};

/* Una fila por integrante (o una sola si no tiene); lo de la vivienda y la familia, combinado. */
const writeDwelling = (sheet: Worksheet, dwelling: IDwellingDetailResource, lastColumn: number): void => {
  const firstRow = sheet.rowCount + 1;
  const families: (IFamilyResource | null)[] = dwelling.families.length > 0 ? dwelling.families : [null];

  families.forEach((family, familyIndex) => {
    const familyFirstRow = sheet.rowCount + 1;
    const members: (IFamilyMemberResource | null)[] = family && family.members.length > 0 ? family.members : [null];
    for (const member of members) {
      const values = [...dwellingValues(dwelling), ...familyValues(dwelling, family, familyIndex), ...memberValues(member)];
      const row = sheet.rowCount + 1;
      values.forEach((value, index) => {
        sheet.getCell(row, FIRST_COLUMN + index).value = orDash(value);
      });
      /* El jefe(a), en negrita en sus datos de persona. */
      styleBodyRow(sheet, row, lastColumn);
      if (member?.relationship === EFamilyRelationship.HEAD) {
        eachCell(sheet, row, PERSON_FIRST_COLUMN, lastColumn, (cell) => {
          cell.font = { ...BODY_FONT, bold: true };
        });
      }
    }
    mergeDown(sheet, familyFirstRow, sheet.rowCount, FAMILY_FIRST_COLUMN, PERSON_FIRST_COLUMN - 1);
  });

  mergeDown(sheet, firstRow, sheet.rowCount, FIRST_COLUMN, FAMILY_FIRST_COLUMN - 1);
};

const fillPeopleSheet = (
  sheet: Worksheet,
  name: string,
  dwellings: IDwellingDetailResource[],
  event: ICensusEvent,
): void => {
  const lastColumn = FIRST_COLUMN + PEOPLE_COLUMNS.length - 1;
  const groupRow = writeReportTop(
    sheet,
    `Viviendas de ${name}`,
    [
      ...reportMetadataOf(event),
      ["Viviendas", dwellings.length],
      ["Personas", dwellings.reduce((sum, dwelling) => sum + dwelling.memberCount, 0)],
    ],
    lastColumn,
  );
  writeGroupHeader(sheet, groupRow, PEOPLE_GROUPS);
  writeColumnHeader(sheet, groupRow + 1, PEOPLE_COLUMNS, COLOR.white);

  for (const dwelling of dwellings) {
    writeDwelling(sheet, dwelling, lastColumn);
  }

  sheet.autoFilter = {
    from: { row: groupRow + 1, column: FIRST_COLUMN },
    to: { row: groupRow + 1, column: lastColumn },
  };
  finishSheet(sheet);
};

/* ---------- Resumen ---------- */

interface ISummaryTotals {
  dwellings: number;
  families: number;
  people: number;
  byStatus: Record<EDwellingStatus, number>;
  underFive: number;
  seniors: number;
  pregnant: number;
  withDisability: number;
  withChronicIllness: number;
  byDamage: Record<EPersonalDamage, number>;
  /* De la vivienda, como el avance y el filtro de la lista (Thony, 2026-12-14). */
  dwellingsWithoutContact: number;
  withoutLocation: number;
}

const STATUSES = Object.values(EDwellingStatus);
const DAMAGES = Object.values(EPersonalDamage);

/* La primera columna dice qué es cada fila: barrios de Samán, un pueblo o una mezcla («Todos»). */
const summaryColumnsOf = (placeHeader: string): IColumn[] => [
  { header: placeHeader, width: 22 },
  { header: "Viviendas", width: 12 },
  { header: "Familias", width: 12 },
  { header: "Personas", width: 12 },
  ...STATUSES.map((status) => ({ header: dwellingStatusLabels[status], width: 14 })),
  { header: ageCountLabels.underFive, width: 14 },
  { header: ageCountLabels.seniors, width: 14 },
  { header: "Gestantes", width: 12 },
  { header: "Con discapacidad", width: 14 },
  { header: "Enfermedad crónica", width: 14 },
  ...DAMAGES.map((damage) => ({ header: personalDamageLabels[damage], width: 14 })),
  { header: "Viviendas sin contacto", width: 14 },
  { header: "Viviendas sin ubicación", width: 14 },
];

const sumOf = (dwellings: IDwellingDetailResource[], valueOf: (dwelling: IDwellingDetailResource) => number) =>
  dwellings.reduce((sum, dwelling) => sum + valueOf(dwelling), 0);

const totalsOf = (dwellings: IDwellingDetailResource[]): ISummaryTotals => {
  const families = dwellings.flatMap((dwelling) => dwelling.families);
  const members = families.flatMap((family) => family.members);
  return {
    dwellings: dwellings.length,
    families: families.length,
    people: sumOf(dwellings, (dwelling) => dwelling.memberCount),
    byStatus: Object.fromEntries(
      STATUSES.map((status) => [status, dwellings.filter((dwelling) => dwelling.status === status).length]),
    ) as Record<EDwellingStatus, number>,
    underFive: sumOf(dwellings, (dwelling) => dwelling.ageCounts.underFive),
    seniors: sumOf(dwellings, (dwelling) => dwelling.ageCounts.seniors),
    pregnant: sumOf(dwellings, (dwelling) => dwelling.pregnantCount),
    withDisability: members.filter((member) => member.conditions.includes(EUserCondition.DISABILITY)).length,
    withChronicIllness: members.filter((member) => member.conditions.includes(EUserCondition.CHRONIC_ILLNESS)).length,
    byDamage: Object.fromEntries(
      DAMAGES.map((damage) => [damage, members.filter((member) => member.personalDamage === damage).length]),
    ) as Record<EPersonalDamage, number>,
    dwellingsWithoutContact: dwellings.filter((dwelling) => !dwelling.hasContact).length,
    withoutLocation: dwellings.filter((dwelling) => dwelling.latitude === null || dwelling.longitude === null).length,
  };
};

const summaryValues = (label: string, totals: ISummaryTotals): (string | number)[] => [
  label,
  totals.dwellings,
  totals.families,
  totals.people,
  ...STATUSES.map((status) => totals.byStatus[status]),
  totals.underFive,
  totals.seniors,
  totals.pregnant,
  totals.withDisability,
  totals.withChronicIllness,
  ...DAMAGES.map((damage) => totals.byDamage[damage]),
  totals.dwellingsWithoutContact,
  totals.withoutLocation,
];

interface ISheetGroup {
  name: string;
  dwellings: IDwellingDetailResource[];
}

const fillSummarySheet = (
  sheet: Worksheet,
  groups: ISheetGroup[],
  title: string,
  placeHeader: string,
  event: ICensusEvent,
): void => {
  const summaryColumns = summaryColumnsOf(placeHeader);
  const lastColumn = FIRST_COLUMN + summaryColumns.length - 1;
  const all = groups.flatMap((group) => group.dwellings);
  const headerRow = writeReportTop(
    sheet,
    title,
    [
      ...reportMetadataOf(event),
      ["Viviendas", all.length],
      ["Personas", sumOf(all, (dwelling) => dwelling.memberCount)],
    ],
    lastColumn,
  );
  writeColumnHeader(sheet, headerRow, summaryColumns, COLOR.lightPink);

  const rows = [
    ...groups.map((group) => summaryValues(group.name, totalsOf(group.dwellings))),
    summaryValues("Total", totalsOf(all)),
  ];
  rows.forEach((values, index) => {
    const row = headerRow + 1 + index;
    values.forEach((value, columnIndex) => {
      sheet.getCell(row, FIRST_COLUMN + columnIndex).value = value;
    });
    styleBodyRow(sheet, row, lastColumn, index === rows.length - 1);
  });
  finishSheet(sheet);
};

/* ---------- Libro y descarga ---------- */

const placeHeaderOf = (isOneCenter: boolean, zones: readonly INeighborhood[]): string => {
  if (!isOneCenter) {
    return "Centro poblado o barrio";
  }
  return zones.some((zone) => !zone.isWholeCenter) ? "Barrio" : "Centro poblado";
};

/*
  Una hoja por barrio o zona, aunque esté vacía (2026-11-30): de un pueblo con barrios (Samán), una
  por barrio; de uno sin barrios, una sola; con «Todos», los barrios de Samán y una por cada pueblo.
*/
const buildWorkbook = (
  ExcelJS: typeof import("exceljs"),
  dwellings: IDwellingDetailResource[],
  populatedCenterId: TPopulatedCenterId | null,
  event: ICensusEvent,
): Workbook => {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Juveco Samán";
  workbook.created = new Date();

  /* La zona retirada («La Noria (sin barrio)») sale solo si todavía le quedan viviendas. */
  const zones = (populatedCenterId ? neighborhoodsOf(populatedCenterId) : NEIGHBORHOODS).filter(
    (zone) => !zone.isRetired || dwellings.some((dwelling) => dwelling.neighborhood.id === zone.id),
  );
  const groups: ISheetGroup[] = zones.map((zone) => ({
    name: neighborhoodLabelOf(zone),
    dwellings: dwellings.filter((dwelling) => dwelling.neighborhood.id === zone.id),
  }));
  const center = populatedCenterById(populatedCenterId);
  const title = center ? `Resumen del padrón de viviendas de ${center.name}` : "Resumen del padrón de viviendas";
  fillSummarySheet(workbook.addWorksheet("Resumen"), groups, title, placeHeaderOf(center !== null, zones), event);
  for (const group of groups) {
    fillPeopleSheet(workbook.addWorksheet(group.name), group.name, group.dwellings, event);
  }
  return workbook;
};

/* Como id-backend: «{Documento} Gdo. {dd.mm.aaaa}.xlsx» (Gdo. = generado). */
const fileNameOf = (today: string, placeName: string | null): string => {
  const [year, month, day] = today.split("-");
  return `Padrón de viviendas${placeName ? ` ${placeName}` : ""} Gdo. ${day}.${month}.${year}.xlsx`;
};

/**
 * Arma el padrón y lo descarga. ExcelJS se baja recién aquí (chunk aparte): el resto de la app
 * no carga sus ~300 KB.
 */
export const downloadCensusWorkbook = async (
  dwellings: IDwellingDetailResource[],
  populatedCenterId: TPopulatedCenterId | null,
  event: ICensusEvent,
): Promise<void> => {
  const imported = await import("exceljs");
  /* ExcelJS es CommonJS: según cómo lo empaquete Vite, las clases llegan en `default` o sueltas. */
  const ExcelJS = ("default" in imported ? imported.default : imported) as typeof import("exceljs");
  const workbook = buildWorkbook(ExcelJS, dwellings, populatedCenterId, event);
  const buffer = await workbook.xlsx.writeBuffer();
  downloadBlob(
    new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
    fileNameOf(todayInLima(), populatedCenterById(populatedCenterId)?.name ?? null),
  );
};
