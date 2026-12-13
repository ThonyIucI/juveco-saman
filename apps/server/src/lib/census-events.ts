import type { createDb } from "@juveco/db";
import { censusEvents } from "@juveco/db/schema/census-events";
import { censusSubmissions } from "@juveco/db/schema/census-submissions";
import { users } from "@juveco/db/schema/users";
import { ECensusEventType, type ICensusEventResource } from "@juveco/shared/census-events";
import { fullName } from "@juveco/shared/people";
import { asc, eq, or } from "drizzle-orm";

import { newId } from "./ids";

type TDb = ReturnType<typeof createDb>;

interface ICensusEventInput {
  type: ECensusEventType;
  /* La persona con sesión que lo hace; `null` desde afuera. */
  userId: string | null;
  submissionId?: string;
  dwellingId?: string;
  note?: string;
}

/** La fila de un movimiento nuevo, para insertarla junto con el cambio que registra (mismo `batch`). */
export const censusEventValues = (input: ICensusEventInput): typeof censusEvents.$inferInsert => ({
  id: newId(),
  type: input.type,
  userId: input.userId,
  submissionId: input.submissionId ?? null,
  dwellingId: input.dwellingId ?? null,
  note: input.note ?? null,
});

/* Cada movimiento con el nombre de quien lo hizo y la vivienda a la que pertenece. */
const selectEvents = (db: TDb) =>
  db
    .select({
      event: censusEvents,
      actor: users,
      submitterName: censusSubmissions.submitterName,
      submissionDwellingId: censusSubmissions.dwellingId,
    })
    .from(censusEvents)
    .leftJoin(users, eq(users.id, censusEvents.userId))
    .leftJoin(censusSubmissions, eq(censusSubmissions.id, censusEvents.submissionId))
    .orderBy(asc(censusEvents.createdAt));

interface IEventRow {
  event: typeof censusEvents.$inferSelect;
  actor: typeof users.$inferSelect | null;
  submitterName: string | null;
  submissionDwellingId: string | null;
}

/* Sin sesión, quien llenó el formulario queda con el nombre que escribió. */
const toEventResource = ({ event, actor, submitterName }: IEventRow): ICensusEventResource => {
  const isPublic = event.type === ECensusEventType.SUBMITTED && event.userId === null;
  return {
    id: event.id,
    type: event.type,
    actorName: actor ? fullName(actor) : isPublic ? submitterName : null,
    isPublic,
    note: event.note,
    createdAt: event.createdAt.toISOString(),
  };
};

/**
 * La historia de cada vivienda (o de una, con `dwellingId`), de lo más antiguo a lo más nuevo: lo
 * suyo más lo de la solicitud de la que salió. Una sola lectura para toda la lista.
 */
export const loadDwellingHistories = async (
  db: TDb,
  dwellingId?: string,
): Promise<Map<string, ICensusEventResource[]>> => {
  const query = selectEvents(db);
  const rows = await (dwellingId
    ? query.where(or(eq(censusEvents.dwellingId, dwellingId), eq(censusSubmissions.dwellingId, dwellingId)))
    : query);
  const histories = new Map<string, ICensusEventResource[]>();
  for (const row of rows) {
    const key = row.event.dwellingId ?? row.submissionDwellingId;
    if (key) {
      histories.set(key, [...(histories.get(key) ?? []), toEventResource(row)]);
    }
  }
  return histories;
};

/** La historia de una solicitud, de lo más antiguo a lo más nuevo. */
export const loadSubmissionHistory = async (db: TDb, submissionId: string): Promise<ICensusEventResource[]> => {
  const rows = await selectEvents(db).where(eq(censusEvents.submissionId, submissionId));
  return rows.map(toEventResource);
};
