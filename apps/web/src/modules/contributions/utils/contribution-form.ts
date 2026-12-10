import { EPaymentMethod, type TPaymentMethod } from "@juveco/shared/activity-item-payments";
import {
  CONTRIBUTION_LINES_REQUIRED_MESSAGE,
  CONTRIBUTION_NOTE_LENGTH_MESSAGE,
  CONTRIBUTION_NOTE_MAX_LENGTH,
  CONTRIBUTION_PERSON_REQUIRED_MESSAGE,
  CONTRIBUTION_QUANTITY_MESSAGE,
  CONTRIBUTION_RECEIVED_BY_MESSAGE,
  CONTRIBUTION_RECEIVED_ON_MESSAGE,
  CONTRIBUTION_STATUS_INVALID_MESSAGE,
  EContributionStatus,
  type IContributionInput,
  type IContributionLineInput,
  type IContributionResource,
  PENDING_LETTER_STATUSES,
  type TContributionStatus,
} from "@juveco/shared/contributions";
import { INVALID_SOLES_MESSAGE, parseSoles, toSolesInput } from "@juveco/shared/money";
import z from "zod";

export const ARTICLE_REQUIRED_MESSAGE = "Elige el artículo.";

/* Hasta dos decimales, con punto o coma: «1,5» kg. */
const QUANTITY_PATTERN = /^\d+([.,]\d{1,2})?$/;

/** «1,5» → 1.5; `null` si no es una cantidad mayor a cero. */
export const parseQuantity = (input: string): number | null => {
  const text = input.trim();
  if (!QUANTITY_PATTERN.test(text)) {
    return null;
  }
  const quantity = Number(text.replace(",", "."));
  return quantity > 0 ? quantity : null;
};

export enum ELineKind {
  MONEY = "MONEY",
  ARTICLE = "ARTICLE",
}

/** Una línea mientras se escribe. El tipo se elige al agregarla y no cambia. */
export interface ILineDraft {
  /** Solo para la `key` de React. */
  key: string;
  kind: ELineKind;
  articleId: string;
  quantity: string;
  method: TPaymentMethod;
  receivedOn: string;
  receivedById: string;
}

const lineSchema = z
  .object({
    key: z.string(),
    kind: z.enum([ELineKind.MONEY, ELineKind.ARTICLE]),
    articleId: z.string(),
    quantity: z.string(),
    method: z.enum([EPaymentMethod.YAPE, EPaymentMethod.CASH]),
    receivedOn: z.string().min(1, CONTRIBUTION_RECEIVED_ON_MESSAGE),
    receivedById: z.string().min(1, CONTRIBUTION_RECEIVED_BY_MESSAGE),
  })
  .superRefine((line, context) => {
    if (line.kind === ELineKind.ARTICLE && !line.articleId) {
      context.addIssue({ code: "custom", path: ["articleId"], message: ARTICLE_REQUIRED_MESSAGE });
    }
    const isMoney = line.kind === ELineKind.MONEY;
    const quantity = isMoney ? parseSoles(line.quantity) : parseQuantity(line.quantity);
    if (quantity === null || quantity <= 0) {
      context.addIssue({
        code: "custom",
        path: ["quantity"],
        message: isMoney ? INVALID_SOLES_MESSAGE : CONTRIBUTION_QUANTITY_MESSAGE,
      });
    }
  });

export const contributionFormSchema = z
  .object({
    /* Uno de los dos: la persona o el negocio, que ya trae a su encargada. */
    userId: z.string(),
    organizationId: z.string(),
    hasLetter: z.boolean(),
    status: z.enum(PENDING_LETTER_STATUSES as [TContributionStatus, ...TContributionStatus[]]),
    followerId: z.string(),
    note: z.string().max(CONTRIBUTION_NOTE_MAX_LENGTH, CONTRIBUTION_NOTE_LENGTH_MESSAGE),
    lines: z.array(lineSchema),
  })
  .superRefine((value, context) => {
    if (!value.userId && !value.organizationId) {
      context.addIssue({ code: "custom", path: ["userId"], message: CONTRIBUTION_PERSON_REQUIRED_MESSAGE });
    }
    if (!value.hasLetter && value.lines.length === 0) {
      context.addIssue({ code: "custom", path: ["lines"], message: CONTRIBUTION_LINES_REQUIRED_MESSAGE });
    }
    if (value.hasLetter && value.lines.length === 0 && value.status === EContributionStatus.RECEIVED) {
      context.addIssue({ code: "custom", path: ["status"], message: CONTRIBUTION_STATUS_INVALID_MESSAGE });
    }
  });

export type TContributionFormValues = z.input<typeof contributionFormSchema>;

let draftCounter = 0;
const nextKey = () => {
  draftCounter += 1;
  return `line-${draftCounter}`;
};

/** Una línea nueva: llega hoy y la recibe quien la anota. */
export const newLineDraft = (kind: ELineKind, today: string, receivedById: string): ILineDraft => ({
  key: nextKey(),
  kind,
  articleId: "",
  quantity: "",
  method: EPaymentMethod.CASH,
  receivedOn: today,
  receivedById,
});

/* Un estado que no es de un oficio pendiente (p. ej. «Recibido») abre en el primero. */
const pendingStatusOf = (status: TContributionStatus | undefined): TContributionStatus =>
  status && PENDING_LETTER_STATUSES.includes(status) ? status : EContributionStatus.TO_DELIVER;

/** Quien apoya, ya elegido al abrir un aporte nuevo (el «+» de su fila). Con negocio, `userId` va vacío. */
export interface IContributorIds {
  userId: string;
  organizationId: string;
}

/* Con negocio se guarda solo el negocio: la persona sale de él. */
const contributorIdsOf = (contribution: IContributionResource): IContributorIds => ({
  userId: contribution.organization ? "" : contribution.person.id,
  organizationId: contribution.organization?.id ?? "",
});

export const buildContributionDefaults = (
  contribution?: IContributionResource,
  contributor?: IContributorIds,
): TContributionFormValues => ({
  ...(contribution ? contributorIdsOf(contribution) : (contributor ?? { userId: "", organizationId: "" })),
  hasLetter: contribution?.hasLetter ?? false,
  status: pendingStatusOf(contribution?.status),
  followerId: contribution?.follower?.id ?? "",
  note: contribution?.note ?? "",
  lines: (contribution?.lines ?? []).map((line) => ({
    key: nextKey(),
    kind: line.article ? ELineKind.ARTICLE : ELineKind.MONEY,
    articleId: line.article?.id ?? "",
    quantity: line.article ? String(line.quantity) : toSolesInput(line.quantity),
    method: line.method ?? EPaymentMethod.CASH,
    receivedOn: line.receivedOn,
    receivedById: line.receivedBy.id,
  })),
});

const toLineInput = (line: TContributionFormValues["lines"][number]): IContributionLineInput => {
  const isMoney = line.kind === ELineKind.MONEY;
  return {
    articleId: isMoney ? null : line.articleId,
    quantity: (isMoney ? parseSoles(line.quantity) : parseQuantity(line.quantity)) ?? 0,
    method: isMoney ? line.method : null,
    receivedOn: line.receivedOn,
    receivedById: line.receivedById,
  };
};

/* La actividad no se elige: la pone la sección donde se anota (la del proyecto o la de una actividad). */
export const toContributionPayload = (value: TContributionFormValues, activityId: string | null): IContributionInput => ({
  userId: value.organizationId ? null : value.userId,
  organizationId: value.organizationId || null,
  activityId,
  hasLetter: value.hasLetter,
  status: value.status,
  followerId: value.hasLetter ? value.followerId || null : null,
  note: value.note.trim() || null,
  lines: value.lines.map(toLineInput),
});
