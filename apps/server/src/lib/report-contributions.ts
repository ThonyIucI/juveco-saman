import { activities } from "@juveco/db/schema/activities";
import { articles } from "@juveco/db/schema/articles";
import { contributionLines, contributions } from "@juveco/db/schema/contributions";
import { organizations } from "@juveco/db/schema/organizations";
import { users } from "@juveco/db/schema/users";
import { roundSoles } from "@juveco/shared/money";
import { fullName } from "@juveco/shared/people";
import type {
  IReportArticleContribution,
  IReportContributedArticle,
  IReportContributions,
  IReportContributor,
  IReportMoneyContribution,
} from "@juveco/shared/project-report";
import { asc, eq } from "drizzle-orm";

import type { TDb } from "../routes/activities";

interface IGroup {
  contributor: IReportContributor;
  activityName: string | null;
  note: string | null;
  money: number;
  /** Por artículo, para sumar si se anotó en varias líneas. */
  articles: Map<string, IReportContributedArticle>;
}

/**
 * Quiénes apoyaron al proyecto y a sus actividades, para el balance (Thony, 2026-12-09). Solo
 * cuenta lo que llegó (las líneas): un oficio sin nada recibido no sale. En el orden en que se
 * anotaron los aportes.
 */
export const loadReportContributions = async (db: TDb, projectId: string): Promise<IReportContributions> => {
  const rows = await db
    .select({
      contributionId: contributions.id,
      person: users,
      organizationName: organizations.name,
      activityName: activities.name,
      note: contributions.note,
      article: articles,
      quantity: contributionLines.quantity,
    })
    .from(contributionLines)
    .innerJoin(contributions, eq(contributions.id, contributionLines.contributionId))
    .innerJoin(users, eq(users.id, contributions.userId))
    .leftJoin(organizations, eq(organizations.id, contributions.organizationId))
    .leftJoin(activities, eq(activities.id, contributions.activityId))
    .leftJoin(articles, eq(articles.id, contributionLines.articleId))
    .where(eq(contributions.projectId, projectId))
    .orderBy(asc(contributions.createdAt), asc(contributionLines.createdAt));

  const groups = rows.reduce((byContribution, row) => {
    const current: IGroup = byContribution.get(row.contributionId) ?? {
      contributor: { person: fullName(row.person), organization: row.organizationName },
      activityName: row.activityName,
      note: row.note?.trim() || null,
      money: 0,
      articles: new Map(),
    };
    if (!row.article) {
      return new Map(byContribution).set(row.contributionId, { ...current, money: current.money + row.quantity });
    }
    const previous = current.articles.get(row.article.id);
    const articlesOf = new Map(current.articles).set(row.article.id, {
      name: row.article.name,
      quantity: (previous?.quantity ?? 0) + row.quantity,
      unit: row.article.unit,
    });
    return new Map(byContribution).set(row.contributionId, { ...current, articles: articlesOf });
  }, new Map<string, IGroup>());

  const list = [...groups.values()];
  const money: IReportMoneyContribution[] = list
    .filter((group) => group.money > 0)
    .map(({ contributor, activityName, note, money: amount }) => ({
      contributor,
      activityName,
      amount: roundSoles(amount),
      note,
    }));
  const articleContributions: IReportArticleContribution[] = list
    .filter((group) => group.articles.size > 0)
    .map(({ contributor, activityName, note, articles: articlesOf }) => ({
      contributor,
      activityName,
      articles: [...articlesOf.values()],
      note,
    }));

  return { money, articles: articleContributions };
};
