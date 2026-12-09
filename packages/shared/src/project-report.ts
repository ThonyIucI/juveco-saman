/**
 * Balance de un evento o proyecto para imprimir o guardar en PDF (Thony, 2026-12-09), en dos
 * versiones: **Directiva** (por actividad, con quién entregó cuánto) y **Público** (las mismas
 * cuentas claras de la portada: montos por concepto, sin nombres). Sin firmas por ahora.
 */
import type { TActivityType } from "./activities";
import type { IActivityBalance } from "./activity-expenses";
import type { IProjectProgress, IProjectResource } from "./projects";
import type { IPublicAccounts } from "./public";

export enum EReportAudience {
  BOARD = "directiva",
  PUBLIC = "publico",
}

export type TReportAudience = `${EReportAudience}`;

export const reportAudienceLabels: Record<TReportAudience, string> = {
  [EReportAudience.BOARD]: "Directiva",
  [EReportAudience.PUBLIC]: "Público",
};

/** Un ingreso o gasto anotado a mano, tal cual. */
export interface IReportLine {
  label: string;
  amount: number;
}

/** Lo que entregó una persona del equipo: el total y a cuántas equivale al precio de la actividad. */
export interface IReportDelivery {
  name: string;
  amount: number;
  itemCount: number;
}

export interface IReportActivity {
  id: string;
  name: string;
  type: TActivityType;
  /** «2026-11-28». */
  eventDate: string;
  balance: IActivityBalance;
  /** Ingresos anotados a mano (inscripciones, donaciones…) y el dinero de los aportes, sin las entregas. */
  incomes: IReportLine[];
  /** Gastos uno por uno; los premios comprados van en `balance.purchasedPrizes`, en un solo total. */
  expenses: IReportLine[];
  /** Por persona, de mayor a menor. Vacío si la actividad no usa entregas. */
  deliveries: IReportDelivery[];
}

export interface IProjectReport {
  project: IProjectResource;
  progress: IProjectProgress;
  /** El dinero de los aportes al proyecto en sí, sin actividad; ya está en `progress`. */
  projectContributions: number;
  /** Para la versión pública: lo mismo que la portada. */
  accounts: IPublicAccounts;
  activities: IReportActivity[];
}
