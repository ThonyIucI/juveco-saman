import { createDb } from "@juveco/db";
import { activities } from "@juveco/db/schema/activities";
import { articles } from "@juveco/db/schema/articles";
import { contributionLines, contributions } from "@juveco/db/schema/contributions";
import { organizations } from "@juveco/db/schema/organizations";
import { users } from "@juveco/db/schema/users";
import { isIsoDate } from "@juveco/shared/dates";
import {
  CONTRIBUTION_ACTIVITY_INVALID_MESSAGE,
  CONTRIBUTION_ARTICLE_NOT_FOUND_MESSAGE,
  CONTRIBUTION_LINES_LENGTH_MESSAGE,
  CONTRIBUTION_LINES_REQUIRED_MESSAGE,
  CONTRIBUTION_LINE_KIND_MESSAGE,
  CONTRIBUTION_MAX_LINES,
  CONTRIBUTION_MEMBER_INVALID_MESSAGE,
  CONTRIBUTION_NOTE_LENGTH_MESSAGE,
  CONTRIBUTION_NOTE_MAX_LENGTH,
  CONTRIBUTION_ORGANIZATION_INVALID_MESSAGE,
  CONTRIBUTION_PERSON_REQUIRED_MESSAGE,
  CONTRIBUTION_QUANTITY_MESSAGE,
  CONTRIBUTION_RECEIVED_BY_MESSAGE,
  CONTRIBUTION_RECEIVED_ON_MESSAGE,
  CONTRIBUTION_STATUSES,
  CONTRIBUTION_STATUS_INVALID_MESSAGE,
  EContributionStatus,
  type IContributionLineResource,
  type IContributionResource,
} from "@juveco/shared/contributions";
import { PAYMENT_METHODS } from "@juveco/shared/activity-item-payments";
import { PRIZE_SOURCE_DELETE_MESSAGE } from "@juveco/shared/activity-prizes";
import { INVALID_SOLES_MESSAGE, hasAtMostTwoDecimals } from "@juveco/shared/money";
import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import { Hono } from "hono";
import { z } from "zod";

import type { TAppEnv } from "../lib/app-env";
import { badRequest, notFound } from "../lib/errors";
import { newId } from "../lib/ids";
import { isNotPrizeContribution, isPrizeContribution } from "../lib/prize-sources";
import { assertProjectOpen } from "../lib/project-guards";
import { ok } from "../lib/response";
import { validateJson } from "../lib/validator";
import { requireAdmin } from "../middleware/require-role";

import { type TDb, assertIsAdmin } from "./activities";
import { optionalLongText } from "./organizations";
import { findProject } from "./projects";

export const CONTRIBUTION_ROUTES = {
  PROJECT_CONTRIBUTIONS: "/projects/:id/contributions",
  CONTRIBUTION: "/contributions/:id",
} as const;

const CONTRIBUTION_NOT_FOUND = "No encontramos ese aporte.";
const PERSON_NOT_FOUND = "No encontramos a quien apoya.";

/*
  Sin artículo es dinero: lleva cómo llegó y el monto con dos decimales. Con artículo, la
  cantidad en su unidad y sin método. Nunca los dos ni ninguno.
*/
const lineSchema = z
  .object({
    articleId: z.string().min(1).nullable(),
    quantity: z.number(CONTRIBUTION_QUANTITY_MESSAGE).positive(CONTRIBUTION_QUANTITY_MESSAGE),
    method: z.enum(PAYMENT_METHODS).nullable(),
    receivedOn: z.string(CONTRIBUTION_RECEIVED_ON_MESSAGE).refine(isIsoDate, CONTRIBUTION_RECEIVED_ON_MESSAGE),
    receivedById: z.string(CONTRIBUTION_RECEIVED_BY_MESSAGE).min(1, CONTRIBUTION_RECEIVED_BY_MESSAGE),
  })
  .superRefine((line, context) => {
    if ((line.articleId === null) === (line.method === null)) {
      context.addIssue({ code: "custom", path: ["method"], message: CONTRIBUTION_LINE_KIND_MESSAGE });
    }
    if (line.articleId === null && !hasAtMostTwoDecimals(line.quantity)) {
      context.addIssue({ code: "custom", path: ["quantity"], message: INVALID_SOLES_MESSAGE });
    }
  });

/*
  Con líneas, el estado es «Recibido» siempre. Sin líneas solo vale con oficio y en un estado
  previo: «Recibido» sin nada recibido no existe. Sin oficio no hay seguimiento.
  Quien apoya es una persona o un negocio: con negocio, la persona se toma de él al guardar.
*/
const contributionSchema = z
  .object({
    userId: z.string().min(1).nullable().optional(),
    organizationId: z.string().min(1).nullable().optional(),
    activityId: z.string().min(1).nullable().optional(),
    hasLetter: z.boolean(),
    status: z.enum(CONTRIBUTION_STATUSES, CONTRIBUTION_STATUS_INVALID_MESSAGE),
    followerId: z.string().min(1).nullable().optional(),
    note: optionalLongText(CONTRIBUTION_NOTE_MAX_LENGTH, CONTRIBUTION_NOTE_LENGTH_MESSAGE),
    lines: z.array(lineSchema).max(CONTRIBUTION_MAX_LINES, CONTRIBUTION_LINES_LENGTH_MESSAGE),
  })
  .superRefine((body, context) => {
    if (!body.userId && !body.organizationId) {
      context.addIssue({ code: "custom", path: ["userId"], message: CONTRIBUTION_PERSON_REQUIRED_MESSAGE });
    }
    if (!body.hasLetter && body.lines.length === 0) {
      context.addIssue({ code: "custom", path: ["lines"], message: CONTRIBUTION_LINES_REQUIRED_MESSAGE });
    }
    if (body.hasLetter && body.lines.length === 0 && body.status === EContributionStatus.RECEIVED) {
      context.addIssue({ code: "custom", path: ["status"], message: CONTRIBUTION_STATUS_INVALID_MESSAGE });
    }
  })
  .transform((body) => ({
    userId: body.organizationId ? null : (body.userId ?? null),
    organizationId: body.organizationId ?? null,
    activityId: body.activityId ?? null,
    hasLetter: body.hasLetter,
    status: body.lines.length > 0 ? EContributionStatus.RECEIVED : body.status,
    followerId: body.hasLetter ? (body.followerId ?? null) : null,
    note: body.note,
    lines: body.lines,
  }));

type TContributionBody = z.output<typeof contributionSchema>;

const followers = alias(users, "followers");
const receivers = alias(users, "receivers");

const toPerson = (person: typeof users.$inferSelect) => ({
  id: person.id,
  firstName: person.firstName,
  paternalLastName: person.paternalLastName,
  maternalLastName: person.maternalLastName,
});

const selectContributions = (db: TDb) =>
  db
    .select({
      contribution: contributions,
      person: users,
      follower: followers,
      organization: organizations,
      activity: { id: activities.id, name: activities.name },
    })
    .from(contributions)
    .innerJoin(users, eq(users.id, contributions.userId))
    .leftJoin(followers, eq(followers.id, contributions.followerId))
    .leftJoin(organizations, eq(organizations.id, contributions.organizationId))
    .leftJoin(activities, eq(activities.id, contributions.activityId));

type TContributionRow = Awaited<ReturnType<ReturnType<typeof selectContributions>["all"]>>[number];

const loadLines = async (db: TDb, contributionIds: string[]): Promise<Map<string, IContributionLineResource[]>> => {
  if (contributionIds.length === 0) {
    return new Map();
  }
  const rows = await db
    .select({ line: contributionLines, article: articles, receivedBy: receivers })
    .from(contributionLines)
    .innerJoin(receivers, eq(receivers.id, contributionLines.receivedById))
    .leftJoin(articles, eq(articles.id, contributionLines.articleId))
    .where(inArray(contributionLines.contributionId, contributionIds))
    .orderBy(asc(contributionLines.receivedOn), asc(contributionLines.createdAt));

  const byContribution = new Map<string, IContributionLineResource[]>();
  for (const { line, article, receivedBy } of rows) {
    const resource: IContributionLineResource = {
      id: line.id,
      article: article ? { id: article.id, name: article.name, category: article.category, unit: article.unit } : null,
      quantity: line.quantity,
      method: line.method,
      receivedOn: line.receivedOn,
      receivedBy: toPerson(receivedBy),
    };
    byContribution.set(line.contributionId, [...(byContribution.get(line.contributionId) ?? []), resource]);
  }
  return byContribution;
};

const toContributionResource = (
  { contribution, person, follower, organization, activity }: TContributionRow,
  lines: IContributionLineResource[],
): IContributionResource => ({
  id: contribution.id,
  projectId: contribution.projectId,
  activity: activity?.id ? { id: activity.id, name: activity.name } : null,
  person: toPerson(person),
  organization: organization ? { id: organization.id, type: organization.type, name: organization.name } : null,
  hasLetter: contribution.hasLetter,
  status: contribution.status,
  follower: follower ? toPerson(follower) : null,
  note: contribution.note,
  lines,
  createdAt: contribution.createdAt.toISOString(),
});

const findContribution = async (db: TDb, id: string): Promise<IContributionResource> => {
  const row = await selectContributions(db).where(eq(contributions.id, id)).get();
  if (!row) {
    throw notFound(CONTRIBUTION_NOT_FOUND);
  }
  const lines = await loadLines(db, [id]);
  return toContributionResource(row, lines.get(id) ?? []);
};

/** La persona que apoya: la elegida o, si se eligió un negocio, su encargada. */
const resolvePersonId = async (db: TDb, body: TContributionBody): Promise<string> => {
  if (body.organizationId) {
    const organization = await db
      .select({ ownerUserId: organizations.ownerUserId })
      .from(organizations)
      .where(eq(organizations.id, body.organizationId))
      .get();
    if (!organization) {
      throw badRequest(CONTRIBUTION_ORGANIZATION_INVALID_MESSAGE);
    }
    return organization.ownerUserId;
  }
  const person = body.userId
    ? await db.select({ id: users.id }).from(users).where(eq(users.id, body.userId)).get()
    : undefined;
  if (!person) {
    throw badRequest(PERSON_NOT_FOUND);
  }
  return person.id;
};

/** Que todo lo elegido exista y corresponda: la actividad, los integrantes y los artículos. */
const assertReferences = async (db: TDb, projectId: string, body: TContributionBody) => {
  if (body.activityId) {
    const activity = await db
      .select({ id: activities.id })
      .from(activities)
      .where(and(eq(activities.id, body.activityId), eq(activities.projectId, projectId)))
      .get();
    if (!activity) {
      throw badRequest(CONTRIBUTION_ACTIVITY_INVALID_MESSAGE);
    }
  }

  const memberIds = new Set([...(body.followerId ? [body.followerId] : []), ...body.lines.map((line) => line.receivedById)]);
  await Promise.all([...memberIds].map((memberId) => assertIsAdmin(db, memberId, CONTRIBUTION_MEMBER_INVALID_MESSAGE)));

  const articleIds = [...new Set(body.lines.flatMap((line) => (line.articleId ? [line.articleId] : [])))];
  if (articleIds.length > 0) {
    const found = await db.select({ id: articles.id }).from(articles).where(inArray(articles.id, articleIds));
    if (found.length !== articleIds.length) {
      throw badRequest(CONTRIBUTION_ARTICLE_NOT_FOUND_MESSAGE);
    }
  }
};

/* Las columnas del aporte, sin sus líneas. */
const toContributionValues = (body: TContributionBody, userId: string) => ({
  userId,
  organizationId: body.organizationId,
  activityId: body.activityId,
  hasLetter: body.hasLetter,
  status: body.status,
  followerId: body.followerId,
  note: body.note,
});

const toLineValues = (contributionId: string, body: TContributionBody) =>
  body.lines.map((line) => ({
    id: newId(),
    contributionId,
    articleId: line.articleId,
    quantity: line.quantity,
    method: line.articleId === null ? line.method : null,
    receivedOn: line.receivedOn,
    receivedById: line.receivedById,
  }));

const findProjectIdOf = async (db: TDb, contributionId: string): Promise<string> => {
  const row = await db
    .select({ projectId: contributions.projectId })
    .from(contributions)
    .where(eq(contributions.id, contributionId))
    .get();
  if (!row) {
    throw notFound(CONTRIBUTION_NOT_FOUND);
  }
  return row.projectId;
};

/**
 * Aportes de un proyecto (acordado 2026-12-09), con oficio o sin él. Cualquier administrador los
 * anota mientras el proyecto esté abierto. Al editar, las líneas llegan completas y reemplazan a
 * las anteriores, en un solo `batch`.
 *
 * El listado va por dueño (Thony, 2026-12-09): sin `activityId`, los del proyecto en general; con
 * él, solo los de esa actividad, que se ven en su resumen. Los de premios no se listan: el premio
 * ya muestra a su donante. Todos siguen contando para agradecer en el balance impreso.
 */
export const contributionRoutes = new Hono<TAppEnv>()
  .get(CONTRIBUTION_ROUTES.PROJECT_CONTRIBUTIONS, requireAdmin, async (context) => {
    const db = createDb();
    const { project } = await findProject(db, context.req.param("id"));
    const activityId = context.req.query("activityId");
    const owner = activityId ? eq(contributions.activityId, activityId) : isNull(contributions.activityId);
    const rows = await selectContributions(db)
      .where(and(eq(contributions.projectId, project.id), owner, isNotPrizeContribution(db)))
      .orderBy(asc(contributions.createdAt));
    const lines = await loadLines(
      db,
      rows.map((row) => row.contribution.id),
    );
    return ok(
      context,
      rows.map((row) => toContributionResource(row, lines.get(row.contribution.id) ?? [])),
    );
  })

  .post(CONTRIBUTION_ROUTES.PROJECT_CONTRIBUTIONS, requireAdmin, validateJson(contributionSchema), async (context) => {
    const body = context.req.valid("json");
    const db = createDb();
    const { project } = await findProject(db, context.req.param("id"));
    await assertProjectOpen(db, project.id);
    await assertReferences(db, project.id, body);
    const userId = await resolvePersonId(db, body);

    const id = newId();
    const lineValues = toLineValues(id, body);
    await db.batch([
      db.insert(contributions).values({ id, projectId: project.id, ...toContributionValues(body, userId) }),
      ...lineValues.map((values) => db.insert(contributionLines).values(values)),
    ]);
    return ok(context, await findContribution(db, id), 201);
  })

  .patch(CONTRIBUTION_ROUTES.CONTRIBUTION, requireAdmin, validateJson(contributionSchema), async (context) => {
    const body = context.req.valid("json");
    const id = context.req.param("id");
    const db = createDb();
    const projectId = await findProjectIdOf(db, id);
    await assertProjectOpen(db, projectId);
    await assertReferences(db, projectId, body);
    const userId = await resolvePersonId(db, body);

    const lineValues = toLineValues(id, body);
    await db.batch([
      db.update(contributions).set(toContributionValues(body, userId)).where(eq(contributions.id, id)),
      db.delete(contributionLines).where(eq(contributionLines.contributionId, id)),
      ...lineValues.map((values) => db.insert(contributionLines).values(values)),
    ]);
    return ok(context, await findContribution(db, id));
  })

  .delete(CONTRIBUTION_ROUTES.CONTRIBUTION, requireAdmin, async (context) => {
    const id = context.req.param("id");
    const db = createDb();
    const projectId = await findProjectIdOf(db, id);
    await assertProjectOpen(db, projectId);
    if (await isPrizeContribution(db, id)) {
      throw badRequest(PRIZE_SOURCE_DELETE_MESSAGE);
    }

    await db.batch([
      db.delete(contributionLines).where(eq(contributionLines.contributionId, id)),
      db.delete(contributions).where(eq(contributions.id, id)),
    ]);
    return ok(context, { id });
  });
