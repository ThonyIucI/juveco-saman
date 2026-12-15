import { createDb } from "@juveco/db";
import { activities } from "@juveco/db/schema/activities";
import { activityExpenses } from "@juveco/db/schema/activity-expenses";
import { activityIncomes } from "@juveco/db/schema/activity-incomes";
import { activityPrizes } from "@juveco/db/schema/activity-prizes";
import { projects } from "@juveco/db/schema/projects";
import { users } from "@juveco/db/schema/users";
import { type TActivityType, activityItemLabels } from "@juveco/shared/activities";
import type { IActivityBalance } from "@juveco/shared/activity-expenses";
import { roundSoles } from "@juveco/shared/money";
import { prizeDonorNameOf } from "@juveco/shared/activity-prizes";
import { fullName } from "@juveco/shared/people";
import {
  EPublicIncomeSource,
  type IPublicAccountLine,
  type IPublicAccounts,
  type IPublicActivity,
  type IPublicHome,
  type IPublicIncomeLine,
  type IPublicPrize,
  type IPublicProject,
} from "@juveco/shared/public";
import { and, asc, desc, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import { Hono } from "hono";

import type { TAppEnv } from "../lib/app-env";
import { ok } from "../lib/response";

import type { TDb } from "./activities";
import { buildBalance, selectPrizes, toPrizeResource } from "./activity-finances";
import { loadProjectOwnMoney } from "./projects";

export const PUBLIC_ROUTES = {
  HOME: "/public/home",
  SURNAMES: "/public/surnames",
} as const;

/* Los apellidos cambian al ritmo de los registros: cinco minutos de caché bastan. */
const SURNAMES_CACHE_CONTROL = "public, max-age=300";

/* La portada cambia poco: un minuto de caché alivia al Worker si se comparte el enlace. */
const CACHE_CONTROL = "public, max-age=60";

const PURCHASED_PRIZES_CONCEPT = "Compra de premios";
const PURCHASES_CONCEPT = "Compra de insumos y materiales";
const DONATIONS_CONCEPT = "Donaciones y apoyos";

/*
  Un ingreso anotado a mano como donación o aporte puede llevar el nombre de quien lo dio en
  el concepto («Donación de Juan»). Todos esos se suman en un solo renglón: nunca se muestra
  cuánto dio cada persona.
*/
const DONATION_CONCEPT_PATTERN = /donaci|aporte|apoyo|colabora/i;

/** Sin repetir, sin importar mayúsculas, en el orden en que aparecen. */
const uniqueConcepts = (concepts: string[]): string[] => {
  const seen = new Set<string>();
  return concepts.filter((concept) => {
    const key = concept.trim().toLocaleLowerCase("es");
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
};

const groupBy = <TRow>(rows: TRow[], keyOf: (row: TRow) => string): Map<string, TRow[]> => {
  const groups = new Map<string, TRow[]>();
  for (const row of rows) {
    groups.set(keyOf(row), [...(groups.get(keyOf(row)) ?? []), row]);
  }
  return groups;
};

const loadActivities = async (db: TDb, projectId: string) => {
  const rows = await db
    .select()
    .from(activities)
    .where(eq(activities.projectId, projectId))
    .orderBy(asc(activities.eventDate), asc(activities.createdAt));
  const ids = rows.map((row) => row.id);
  if (ids.length === 0) {
    return { rows, prizes: [], incomes: [], expenses: [], balances: [] };
  }

  const [prizes, incomes, expenses, balances] = await Promise.all([
    selectPrizes(db).where(inArray(activityPrizes.activityId, ids)).orderBy(asc(activityPrizes.createdAt)),
    db
      .select({ concept: activityIncomes.concept, amount: activityIncomes.amount })
      .from(activityIncomes)
      /* Las entregas del equipo ya van dentro de «Venta de …» del tipo (balance `collected`). */
      .where(and(inArray(activityIncomes.activityId, ids), isNull(activityIncomes.deliveredById))),
    db
      .select({ concept: activityExpenses.concept, amount: activityExpenses.amount })
      .from(activityExpenses)
      .where(inArray(activityExpenses.activityId, ids)),
    /* El mismo balance del panel: así la portada y la directiva nunca muestran cifras distintas. */
    Promise.all(rows.map(async (row) => ({ type: row.type, balance: await buildBalance(db, row.id) }))),
  ]);
  return { rows, prizes: prizes.map(toPrizeResource), incomes, expenses, balances };
};

interface IAmountRow {
  concept: string;
  amount: number;
}

/** Suma los renglones del mismo concepto (sin importar mayúsculas), de mayor a menor monto. */
const sumByConcept = (rows: IAmountRow[]): IPublicAccountLine[] => {
  const totals = new Map<string, IPublicAccountLine>();
  for (const { concept, amount } of rows) {
    const label = concept.trim();
    const key = label.toLocaleLowerCase("es");
    totals.set(key, { label: totals.get(key)?.label ?? label, amount: (totals.get(key)?.amount ?? 0) + amount });
  }
  return [...totals.values()]
    .map((line) => ({ ...line, amount: roundSoles(line.amount) }))
    .filter((line) => line.amount > 0)
    .sort((first, second) => second.amount - first.amount);
};

/* `contributionMoney`: el dinero de los aportes (2026-12-09), que va en el mismo renglón. */
const otherIncomeLines = (incomes: IAmountRow[], contributionMoney: number): IPublicIncomeLine[] => {
  const isDonation = ({ concept }: IAmountRow) => DONATION_CONCEPT_PATTERN.test(concept);
  const donated = roundSoles(
    incomes.filter(isDonation).reduce((total, income) => total + income.amount, contributionMoney),
  );
  return [
    ...sumByConcept(incomes.filter((income) => !isDonation(income))).map((line) => ({
      ...line,
      source: EPublicIncomeSource.OTHER,
    })),
    ...(donated > 0 ? [{ label: DONATIONS_CONCEPT, amount: donated, source: EPublicIncomeSource.DONATIONS }] : []),
  ];
};

type TActivityBalances = { type: TActivityType; balance: IActivityBalance }[];

/**
 * Cuentas claras del proyecto con montos **por concepto**, nunca por persona. Los totales salen
 * de `buildBalance`: lo cobrado de cartillas es `collected - incomes` (los pagos de los equipos
 * no cuentan; las inscripciones entran como ingresos anotados a mano). También las usa el
 * balance en PDF para el público.
 */
export const buildAccounts = (
  incomes: IAmountRow[],
  expenses: IAmountRow[],
  balances: TActivityBalances,
  projectContributions: number,
  projectPurchases: number,
): IPublicAccounts => {
  const salesLines = sumByConcept(
    balances.map(({ type, balance }) => ({
      concept: activityItemLabels[type].sales,
      amount: balance.collected - balance.incomes,
    })),
  ).map((line) => ({ ...line, source: EPublicIncomeSource.SALES }));
  const purchasedPrizes = roundSoles(balances.reduce((total, { balance }) => total + balance.purchasedPrizes, 0));
  /* Los de cada actividad ya están en su `collected`; los del proyecto se suman aparte. */
  const contributionMoney = roundSoles(
    balances.reduce((total, { balance }) => total + balance.contributions, projectContributions),
  );

  const collected = roundSoles(
    balances.reduce((total, { balance }) => total + balance.collected, projectContributions),
  );
  /* Las compras de cada actividad ya están en su `expenses`; las del proyecto se suman aparte. */
  const spent = roundSoles(
    balances.reduce((total, { balance }) => total + balance.purchasedPrizes + balance.expenses, projectPurchases),
  );
  const purchaseMoney = roundSoles(balances.reduce((total, { balance }) => total + balance.purchases, projectPurchases));

  return {
    collected,
    spent,
    remaining: roundSoles(collected - spent),
    incomes: [...salesLines, ...otherIncomeLines(incomes, contributionMoney)].sort((first, second) => second.amount - first.amount),
    expenses: sumByConcept([
      ...(purchasedPrizes > 0 ? [{ concept: PURCHASED_PRIZES_CONCEPT, amount: purchasedPrizes }] : []),
      ...(purchaseMoney > 0 ? [{ concept: PURCHASES_CONCEPT, amount: purchaseMoney }] : []),
      ...expenses,
    ]),
  };
};

const toPublicProject = async (db: TDb, project: typeof projects.$inferSelect): Promise<IPublicProject> => {
  const [{ rows, prizes, incomes, expenses, balances }, own] = await Promise.all([
    loadActivities(db, project.id),
    loadProjectOwnMoney(db, project.id),
  ]);
  const prizesByActivity = groupBy(prizes, (prize) => prize.activityId);

  const publicActivities = rows.map((row): IPublicActivity => {
    const ownPrizes = prizesByActivity.get(row.id) ?? [];
    return {
      id: row.id,
      name: row.name,
      type: row.type,
      eventDate: row.eventDate,
      prizes: ownPrizes.map(
        (prize): IPublicPrize => ({
          name: prize.name,
          /* Si lo donó un negocio, el negocio (Thony, 2026-12-14). */
          donorName: prizeDonorNameOf(prize),
          winner: prize.winner ? { serial: prize.winner.serial, name: fullName(prize.winner.buyer) } : null,
        }),
      ),
    };
  });

  const supporters = uniqueConcepts(
    prizes.flatMap((prize) => {
      const donorName = prizeDonorNameOf(prize);
      return donorName ? [donorName] : [];
    }),
  ).sort((first, second) => first.localeCompare(second, "es"));

  return {
    id: project.id,
    type: project.type,
    name: project.name,
    description: project.description,
    startDate: project.startDate,
    endDate: project.endDate,
    beneficiaryCount: project.beneficiaryCount,
    isClosed: project.closedAt !== null,
    activities: publicActivities,
    accounts: buildAccounts(incomes, expenses, balances, own.contributions, own.purchases),
    supporters,
  };
};

/**
 * La portada pública (acordado 2026-11-25), sin sesión: el evento o proyecto más reciente con
 * sus actividades, premios (con donante y ganador) y sus cuentas claras con montos por concepto
 * (Thony, 2026-11-25), nunca por persona: quienes apoyaron van aparte, solo con el nombre.
 */
export const publicRoutes = new Hono<TAppEnv>().get(PUBLIC_ROUTES.HOME, async (context) => {
  const db = createDb();
  const project = await db
    .select()
    .from(projects)
    .orderBy(desc(projects.startDate), desc(projects.createdAt))
    .limit(1)
    .get();

  const home: IPublicHome = { project: project ? await toPublicProject(db, project) : null };
  context.header("Cache-Control", CACHE_CONTROL);
  return ok(context, home);
})
  /*
    Los apellidos ya escritos, paternos y maternos juntos, para sugerirlos al escribir uno
    (backlog de apellidos, 2026-12-12): así cada familia queda escrita siempre igual. Solo el
    apellido suelto, nunca quién lo lleva: el formulario público también lo usa sin exponer a nadie.
  */
  .get(PUBLIC_ROUTES.SURNAMES, async (context) => {
    const db = createDb();
    const [paternal, maternal] = await Promise.all([
      db.selectDistinct({ surname: users.paternalLastName }).from(users).where(isNotNull(users.paternalLastName)),
      db.selectDistinct({ surname: users.maternalLastName }).from(users).where(isNotNull(users.maternalLastName)),
    ]);
    const surnames = [...new Set([...paternal, ...maternal].map((row) => row.surname ?? "").filter(Boolean))].sort(
      (first, second) => first.localeCompare(second, "es"),
    );
    context.header("Cache-Control", SURNAMES_CACHE_CONTROL);
    return ok(context, surnames);
  });
