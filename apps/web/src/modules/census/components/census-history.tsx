import {
  type ECensusEventType,
  type ICensusEventResource,
  censusEventActorLabels,
} from "@juveco/shared/census-events";
import type { IDwellingResource } from "@juveco/shared/dwellings";
import { UserCheck } from "lucide-react";

import { DataRow, MissingValue } from "@/common/components/flat-section";
import PersonAvatarHint from "@/common/components/person-avatar-hint";
import { formatTableDate, formatTableTime } from "@/common/utils/format-date";

const PUBLIC_SUFFIX = " (formulario público)";

/* «Juan Pérez (formulario público)», o `null` si no se sabe quién fue. */
const actorTextOf = (event: ICensusEventResource): string | null =>
  event.actorName ? `${event.actorName}${event.isPublic ? PUBLIC_SUFFIX : ""}` : null;

/** Quién hizo el último movimiento de ese tipo («Rechazado por …»), o `null` si no se sabe. */
export const lastActorOf = (history: ICensusEventResource[], type: ECensusEventType): string | null =>
  [...history].reverse().find((event) => event.type === type)?.actorName ?? null;

const eventDateOf =(event: ICensusEventResource): string =>
  `${formatTableDate(event.createdAt)}, ${formatTableTime(event.createdAt)}`;

/** La historia en la burbuja: «Aprobado por: Rosa Díaz» y debajo la fecha, un movimiento por bloque. */
function CensusHistoryHint({ history }: { history: ICensusEventResource[] }) {
  return (
    <span className="flex flex-col gap-1.5 text-left">
      {history.map((event) => (
        <span key={event.id} className="flex flex-col">
          <span>
            {censusEventActorLabels[event.type]}: {actorTextOf(event) ?? "Sin dato"}
          </span>
          <span className="font-normal opacity-70">{eventDateOf(event)}</span>
        </span>
      ))}
    </span>
  );
}

/**
 * Las iniciales de quien se responsabiliza por la vivienda; al pasar el mouse, su historia (quién
 * la llenó, la aprobó o la registró). Como `RowActions`: tocarlas no abre la vivienda.
 */
export function DwellingResponsibleAvatar({ dwelling }: { dwelling: IDwellingResource }) {
  const name = dwelling.registeredByName;
  if (!name) {
    return null;
  }
  return (
    <div className="flex" onClick={(event) => event.stopPropagation()}>
      <PersonAvatarHint
        name={name}
        label={`Responsable: ${name}`}
        hint={dwelling.history.length > 0 ? <CensusHistoryHint history={dwelling.history} /> : undefined}
      />
    </div>
  );
}

/** La historia como filas del detalle: «Aprobado por» → «Rosa Díaz» y la fecha. */
export function CensusHistoryRows({ history }: { history: ICensusEventResource[] }) {
  if (history.length === 0) {
    return (
      <DataRow icon={UserCheck} label="Registrado por">
        <MissingValue>Sin dato</MissingValue>
      </DataRow>
    );
  }
  return history.map((event) => (
    <DataRow key={event.id} icon={UserCheck} label={censusEventActorLabels[event.type]}>
      <span className="block">{actorTextOf(event) ?? <MissingValue>Sin dato</MissingValue>}</span>
      <span className="block text-xs font-normal text-muted-foreground">{eventDateOf(event)}</span>
    </DataRow>
  ));
}
