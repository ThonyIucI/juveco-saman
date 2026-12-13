/**
 * Balance de un evento o proyecto para imprimir o guardar en PDF (Thony, 2026-12-09), en dos
 * versiones: **Directiva** (por actividad, con quién entregó cuánto) y **Público** (las mismas
 * cuentas claras de la portada: montos por concepto). Las dos cierran con quiénes apoyaron, en
 * dinero y en artículos, con sus nombres. Sin firmas por ahora.
 */
import type { TActivityType } from "./activities";
import type { IActivityBalance } from "./activity-expenses";
import type { TArticleUnit } from "./articles";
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
  /** La nota del ingreso, si tiene; sale entre paréntesis (Thony, 2026-12-09). */
  note?: string | null;
}

/** Lo que entregó una persona del equipo: el total y a cuántas equivale al precio de la actividad. */
export interface IReportDelivery {
  name: string;
  amount: number;
  itemCount: number;
  /** La nota de la entrega, si tiene; sale entre paréntesis. */
  note: string | null;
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
  /**
   * Egresos uno por uno: primero cada premio comprado («Premio: Licuadora», acordado 2026-12-09),
   * luego los gastos y las compras. Suman `balance.purchasedPrizes + balance.expenses`.
   */
  expenses: IReportLine[];
  /** Por persona, de mayor a menor. Vacío si la actividad no usa entregas. */
  deliveries: IReportDelivery[];
}

/** Quién apoyó: la persona y, si apoyó como negocio, el negocio (la persona es su encargado). */
export interface IReportContributor {
  person: string;
  organization: string | null;
}

/**
 * Un aporte en dinero: quién, para qué actividad (null: el evento en sí) y cuánto. Sale dentro de
 * su actividad, no mezclado con los del evento (Thony, 2026-12-13).
 */
export interface IReportMoneyContribution {
  contributor: IReportContributor;
  activityId: string | null;
  amount: number;
  /** La nota del aporte, si tiene; sale entre paréntesis. */
  note: string | null;
}

export interface IReportContributedArticle {
  name: string;
  quantity: number;
  unit: TArticleUnit;
}

/**
 * Un aporte en artículos (o servicios), cada artículo una vez con su cantidad sumada. Los premios
 * donados también son aportes de su actividad y salen acá, con su donante.
 */
export interface IReportArticleContribution {
  contributor: IReportContributor;
  activityId: string | null;
  articles: IReportContributedArticle[];
  note: string | null;
}

/** Quiénes apoyaron (Thony, 2026-12-09): un aporte con dinero y artículos sale en las dos listas. */
export interface IReportContributions {
  money: IReportMoneyContribution[];
  articles: IReportArticleContribution[];
}

export interface IProjectReport {
  project: IProjectResource;
  progress: IProjectProgress;
  /** El dinero de los aportes al proyecto en sí, sin actividad; ya está en `progress`. */
  projectContributions: number;
  /** Para la versión pública: lo mismo que la portada. */
  accounts: IPublicAccounts;
  activities: IReportActivity[];
  /** De todo el proyecto, con sus actividades; su dinero ya está en `progress`. */
  contributions: IReportContributions;
}
