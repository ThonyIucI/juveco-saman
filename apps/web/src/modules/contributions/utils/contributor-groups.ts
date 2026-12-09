import { EArticleCategory, type TArticleUnit, formatQuantity } from "@juveco/shared/articles";
import {
  EContributionStatus,
  type IContributionResource,
  type TContributionStatus,
} from "@juveco/shared/contributions";
import { EPaymentMethod, paymentMethodLabels } from "@juveco/shared/activity-item-payments";
import { formatSoles, roundSoles } from "@juveco/shared/money";
import { fullName } from "@juveco/shared/people";
import type { IOrganizationSummary } from "@juveco/shared/organizations";

/** Un artículo dado, sumado entre todos los aportes de la misma persona. */
export interface IGivenArticle {
  id: string;
  name: string;
  quantity: number;
  unit: TArticleUnit;
  isService: boolean;
}

/** Un aportante con todo lo que dio en el proyecto, aunque haya llegado en días distintos. */
export interface IContributorGroup {
  key: string;
  personId: string;
  personName: string;
  organization: IOrganizationSummary | null;
  money: number;
  articles: IGivenArticle[];
  /** Los oficios que todavía no reciben nada: su estado se ve en la fila. */
  pendingStatuses: TContributionStatus[];
  contributions: IContributionResource[];
}

const groupKeyOf = (contribution: IContributionResource) =>
  `${contribution.person.id}:${contribution.organization?.id ?? ""}`;

const isPending = (contribution: IContributionResource) =>
  contribution.hasLetter && contribution.status !== EContributionStatus.RECEIVED;

const sumArticles = (contributions: IContributionResource[]): IGivenArticle[] => {
  const totals = new Map<string, IGivenArticle>();
  for (const line of contributions.flatMap((contribution) => contribution.lines)) {
    if (!line.article) {
      continue;
    }
    const current = totals.get(line.article.id);
    totals.set(line.article.id, {
      id: line.article.id,
      name: line.article.name,
      unit: line.article.unit,
      isService: line.article.category === EArticleCategory.SERVICES,
      quantity: roundSoles((current?.quantity ?? 0) + line.quantity),
    });
  }
  return [...totals.values()].sort((first, second) => first.name.localeCompare(second.name, "es"));
};

const toGroup = (key: string, contributions: IContributionResource[]): IContributorGroup => {
  const [first] = contributions as [IContributionResource, ...IContributionResource[]];
  return {
    key,
    personId: first.person.id,
    personName: fullName(first.person),
    organization: first.organization,
    money: roundSoles(
      contributions
        .flatMap((contribution) => contribution.lines)
        .filter((line) => line.article === null)
        .reduce((total, line) => total + line.quantity, 0),
    ),
    articles: sumArticles(contributions),
    pendingStatuses: contributions.filter(isPending).map((contribution) => contribution.status),
    contributions,
  };
};

/**
 * Una fila por aportante (Thony, 2026-12-09): la misma persona con el mismo negocio junta todos
 * sus aportes; a título personal es otro aportante. Ordenados por el nombre que se ve.
 */
export const groupByContributor = (contributions: IContributionResource[]): IContributorGroup[] => {
  const groups = new Map<string, IContributionResource[]>();
  for (const contribution of contributions) {
    const key = groupKeyOf(contribution);
    groups.set(key, [...(groups.get(key) ?? []), contribution]);
  }
  return [...groups.entries()]
    .map(([key, entries]) => toGroup(key, entries))
    .sort((first, second) => titleOf(first).localeCompare(titleOf(second), "es"));
};

/** El nombre de la fila: el negocio si apoya a nombre de él; si no, la persona. */
export const titleOf = (group: IContributorGroup): string => group.organization?.name ?? group.personName;

export const givenText = (article: IGivenArticle): string => formatQuantity(article.quantity, article.unit);

type TContributionLine = IContributionResource["lines"][number];

/** Qué llegó en una línea: el artículo, o «Dinero (Yape)». */
export const lineWhatText = (line: TContributionLine): string =>
  line.article ? line.article.name : `Dinero (${paymentMethodLabels[line.method ?? EPaymentMethod.CASH]})`;

/** Cuánto llegó: en soles o en la unidad del artículo. */
export const lineAmountText = (line: TContributionLine): string =>
  line.article ? formatQuantity(line.quantity, line.article.unit) : formatSoles(line.quantity);
