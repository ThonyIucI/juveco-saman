/**
 * Aportes de un proyecto (acordado 2026-12-09). Todo lo que da la gente va en una sola lista,
 * con oficio o sin él: primero va el oficio y, cuando llega el apoyo, se le agregan líneas. Quien
 * apoya de palabra o por su cuenta se anota cuando llega, ya como «Recibido».
 *
 * Cada línea es dinero (sin artículo: soles y cómo llegó) o un artículo del catálogo con su
 * cantidad. El trabajo o lo inmaterial es un artículo de Servicios.
 */
import type { TPaymentMethod } from "./activity-item-payments";
import type { IActivityItemPerson } from "./activity-items";
import type { TArticleCategory, TArticleUnit } from "./articles";
import type { IOrganizationSummary } from "./organizations";

export enum EContributionStatus {
  TO_DELIVER = "TO_DELIVER",
  DELIVERED = "DELIVERED",
  COMMITTED = "COMMITTED",
  RECEIVED = "RECEIVED",
  DECLINED = "DECLINED",
}

export type TContributionStatus = `${EContributionStatus}`;

export const CONTRIBUTION_STATUSES = Object.values(EContributionStatus) as [
  TContributionStatus,
  ...TContributionStatus[],
];

export const contributionStatusLabels: Record<TContributionStatus, string> = {
  [EContributionStatus.TO_DELIVER]: "Por entregar",
  [EContributionStatus.DELIVERED]: "Entregado",
  [EContributionStatus.COMMITTED]: "Comprometido",
  [EContributionStatus.RECEIVED]: "Recibido",
  [EContributionStatus.DECLINED]: "No apoyará",
};

/** Los que se eligen a mano en un oficio sin nada recibido; «Recibido» lo pone la primera línea. */
export const PENDING_LETTER_STATUSES: TContributionStatus[] = [
  EContributionStatus.TO_DELIVER,
  EContributionStatus.DELIVERED,
  EContributionStatus.COMMITTED,
  EContributionStatus.DECLINED,
];

export const CONTRIBUTION_NOTE_MAX_LENGTH = 500;
/* Un aporte no trae cientos de cosas: es un tope contra pegados por error. */
export const CONTRIBUTION_MAX_LINES = 50;

export const CONTRIBUTION_PERSON_REQUIRED_MESSAGE = "Elige quién apoya: una persona o un negocio.";
export const CONTRIBUTION_ORGANIZATION_INVALID_MESSAGE = "No encontramos ese negocio.";
export const CONTRIBUTION_ACTIVITY_INVALID_MESSAGE = "Esa actividad no es de este proyecto.";
export const CONTRIBUTION_LINES_REQUIRED_MESSAGE = "Sin oficio, anota lo que llegó.";
export const CONTRIBUTION_STATUS_INVALID_MESSAGE = "Elige en qué va el oficio.";
export const CONTRIBUTION_NOTE_LENGTH_MESSAGE = `La nota va hasta ${CONTRIBUTION_NOTE_MAX_LENGTH} caracteres.`;
export const CONTRIBUTION_LINES_LENGTH_MESSAGE = `Un aporte va hasta ${CONTRIBUTION_MAX_LINES} líneas.`;
export const CONTRIBUTION_LINE_KIND_MESSAGE = "Cada línea es dinero (con Yape o efectivo) o un artículo, no los dos.";
export const CONTRIBUTION_QUANTITY_MESSAGE = "Escribe una cantidad mayor a cero.";
export const CONTRIBUTION_RECEIVED_ON_MESSAGE = "Elige cuándo llegó.";
export const CONTRIBUTION_RECEIVED_BY_MESSAGE = "Elige quién lo recibió.";
export const CONTRIBUTION_MEMBER_INVALID_MESSAGE = "Elige a un integrante de la directiva.";
export const CONTRIBUTION_ARTICLE_NOT_FOUND_MESSAGE = "No encontramos ese artículo.";

/** El artículo de una línea, con lo justo para mostrar la cantidad. */
export interface IContributionArticle {
  id: string;
  name: string;
  category: TArticleCategory;
  unit: TArticleUnit;
}

/** Una cosa que llegó. Sin `article`, es dinero: `quantity` en soles y `method` dice cómo. */
export interface IContributionLineResource {
  id: string;
  article: IContributionArticle | null;
  quantity: number;
  method: TPaymentMethod | null;
  /** «2026-12-09». */
  receivedOn: string;
  receivedBy: IActivityItemPerson;
}

/** Un aporte tal como lo devuelve la API. */
export interface IContributionResource {
  id: string;
  projectId: string;
  activity: { id: string; name: string } | null;
  person: IActivityItemPerson;
  organization: IOrganizationSummary | null;
  hasLetter: boolean;
  status: TContributionStatus;
  follower: IActivityItemPerson | null;
  note: string | null;
  lines: IContributionLineResource[];
  createdAt: string;
}

export interface IContributionLineInput {
  articleId: string | null;
  quantity: number;
  method: TPaymentMethod | null;
  receivedOn: string;
  receivedById: string;
}

/**
 * Lo que se manda al crear o editar. Las líneas van completas: al editar reemplazan a las
 * anteriores. Con líneas el estado queda «Recibido»; sin líneas solo vale con oficio.
 *
 * Quien apoya es una persona **o** un negocio (Thony, 2026-12-09): con `organizationId`, la
 * persona es su encargada y `userId` va `null`.
 */
export interface IContributionInput {
  userId: string | null;
  organizationId: string | null;
  activityId: string | null;
  hasLetter: boolean;
  /** Solo cuenta sin líneas. */
  status: TContributionStatus;
  followerId: string | null;
  note: string | null;
  lines: IContributionLineInput[];
}
