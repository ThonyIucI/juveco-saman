import { IconButton } from "@juveco/ui/components/icon-button";
import { Skeleton } from "@juveco/ui/components/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@juveco/ui/components/table";
import {
  ECensusSubmissionStatus,
  type ICensusSubmissionResource,
  submissionReferenceOf,
} from "@juveco/shared/census-submissions";
import { placeLabelOf } from "@juveco/shared/neighborhoods";
import { Loader2, MessageCircleCheck } from "lucide-react";

import CompletenessRing from "@/common/components/completeness-ring";
import NeighborhoodBadge from "@/common/components/neighborhood-badge";
import { FADE_IN_CLASS } from "@/common/constants/motion";
import { formatDayMonth } from "@/common/utils/format-date";

import SubmissionStatusBadge from "./submission-status-badge";

const TABLE_SKELETON_ROWS = 6;
const TABLE_COLUMNS = 8;
const CARD_SKELETON_COUNT = 4;
const NOTIFY_LABEL = "Marcar como notificada";

interface ISubmissionListProps {
  submissions: ICensusSubmissionResource[];
  isLoading: boolean;
  onOpen: (submission: ICensusSubmissionResource) => void;
  /** Ya se le mandó a la familia el mensaje de confirmación: la pasa a «En revisión». */
  onMarkNotified?: (submission: ICensusSubmissionResource) => void;
  /** La que se está marcando: su botón espera y no se toca dos veces. */
  notifyingId?: string | null;
}

const peopleLabel = (count: number) => (count === 1 ? "1 persona" : `${count} personas`);

interface INotifyButtonProps {
  submission: ICensusSubmissionResource;
  onMarkNotified: (submission: ICensusSubmissionResource) => void;
  isNotifying: boolean;
  className?: string;
}

/* Solo en las que nadie ha visto todavía: en revisión ya se avisó. */
function NotifyButton({ submission, onMarkNotified, isNotifying, className }: INotifyButtonProps) {
  if (submission.status !== ECensusSubmissionStatus.PENDING) {
    return null;
  }
  return (
    <IconButton
      label={NOTIFY_LABEL}
      size="sm"
      isBordered
      disabled={isNotifying}
      aria-busy={isNotifying}
      className={className}
      onClick={(event) => {
        /* El clic no abre la revisión de la fila. */
        event.stopPropagation();
        onMarkNotified(submission);
      }}
    >
      {isNotifying ? <Loader2 className="animate-spin motion-reduce:animate-none" /> : <MessageCircleCheck />}
    </IconButton>
  );
}

/**
 * Tabla de escritorio de las solicitudes, una columna por dato: código, jefe(a) (con cuántas
 * personas), barrio, quién la envió, fecha y estado. Tocar la fila abre la revisión. En celular van las cards.
 */
export function SubmissionTable({
  submissions,
  isLoading,
  onOpen,
  onMarkNotified,
  notifyingId = null,
}: ISubmissionListProps) {
  const columnCount = onMarkNotified ? TABLE_COLUMNS : TABLE_COLUMNS - 1;
  return (
    <div className="hidden overflow-hidden rounded-sm border border-border bg-card md:block">
      <Table>
        <TableHeader>
          <TableRow className="bg-muted hover:bg-muted">
            <TableHead className="w-px">Avance</TableHead>
            <TableHead className="w-px whitespace-nowrap">Código</TableHead>
            <TableHead>Jefe(a) de hogar</TableHead>
            <TableHead>Barrio</TableHead>
            <TableHead>Enviada por</TableHead>
            <TableHead>Fecha</TableHead>
            <TableHead>Estado</TableHead>
            {/* Acciones: sin título. */}
            {onMarkNotified && <TableHead className="w-px" />}
          </TableRow>
        </TableHeader>
        <TableBody className={isLoading ? undefined : FADE_IN_CLASS}>
          {isLoading
            ? Array.from({ length: TABLE_SKELETON_ROWS }, (_, index) => (
                <TableRow key={index}>
                  {Array.from({ length: columnCount }, (_, cell) => (
                    <TableCell key={cell}>
                      <Skeleton className="h-5 w-full max-w-28 rounded-md" />
                    </TableCell>
                  ))}
                </TableRow>
              ))
            : submissions.map((submission) => (
                <TableRow key={submission.id} className="cursor-pointer" onClick={() => onOpen(submission)}>
                  <TableCell className="w-px">
                    <CompletenessRing
                      completeness={submission.completeness}
                      subject={`Solicitud ${submissionReferenceOf(submission.id)}`}
                      className="justify-center"
                    />
                  </TableCell>
                  <TableCell className="w-px text-sm whitespace-nowrap text-foreground tabular-nums">
                    {submissionReferenceOf(submission.id)}
                  </TableCell>
                  <TableCell>
                    <span className="block max-w-md truncate font-heading font-semibold text-foreground">
                      {submission.headName}
                    </span>
                    <span className="block text-sm text-muted-foreground">{peopleLabel(submission.memberCount)}</span>
                  </TableCell>
                  <TableCell>
                    <NeighborhoodBadge neighborhood={submission.neighborhood} hasIcon={false} />
                  </TableCell>
                  <TableCell className="text-sm text-foreground">{submission.submitterName}</TableCell>
                  <TableCell className="text-sm whitespace-nowrap text-muted-foreground">
                    {formatDayMonth(submission.createdAt)}
                  </TableCell>
                  <TableCell>
                    <SubmissionStatusBadge status={submission.status} />
                  </TableCell>
                  {onMarkNotified && (
                    <TableCell className="w-px">
                      {submission.status === ECensusSubmissionStatus.PENDING && (
                        /* Una rayita del alto del botón (sm = 36 px) lo separa de los datos de la fila. */
                        <div className="flex items-center justify-end gap-3">
                          <span aria-hidden className="h-9 w-px bg-border" />
                          <NotifyButton
                            submission={submission}
                            onMarkNotified={onMarkNotified}
                            isNotifying={notifyingId === submission.id}
                          />
                        </div>
                      )}
                    </TableCell>
                  )}
                </TableRow>
              ))}
        </TableBody>
      </Table>
    </div>
  );
}

/** Cards de las solicitudes en celular: header gris con el jefe y el estado; abajo, código, barrio, quién envió y la fecha. */
export function SubmissionCardList({
  submissions,
  isLoading,
  onOpen,
  onMarkNotified,
  notifyingId = null,
}: ISubmissionListProps) {
  if (isLoading) {
    return (
      <div className="space-y-3 md:hidden">
        {Array.from({ length: CARD_SKELETON_COUNT }, (_, index) => (
          <div key={index} className="overflow-hidden rounded-sm border border-border bg-card">
            <div className="space-y-2 border-b border-border bg-muted p-3">
              <Skeleton className="h-6 w-48 rounded-md" />
              <Skeleton className="h-4 w-24 rounded-md" />
            </div>
            <div className="space-y-2 p-3">
              <Skeleton className="h-6 w-full rounded-md" />
              <Skeleton className="h-5 w-full rounded-md" />
              <Skeleton className="h-5 w-full rounded-md" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className={`space-y-3 md:hidden ${FADE_IN_CLASS}`}>
      {submissions.map((submission) => (
        /*
          La card no es un botón (dentro no cabe otro): el del nombre se estira sobre toda la card
          (`after:inset-0`) y la acción queda encima con `relative z-10`.
        */
        <div
          key={submission.id}
          className="relative overflow-hidden rounded-sm border border-border bg-card transition-colors hover:border-primary/40 has-[[data-open]:focus-visible]:ring-4 has-[[data-open]:focus-visible]:ring-ring/30"
        >
          <div className="flex items-center gap-3 border-b border-border bg-muted p-3">
            <button
              type="button"
              data-open
              onClick={() => onOpen(submission)}
              className="min-w-0 flex-1 cursor-pointer text-left outline-none after:absolute after:inset-0"
            >
              <span className="line-clamp-2 font-heading text-lg font-semibold wrap-anywhere text-foreground">
                {submission.headName}
              </span>
              <span className="block text-sm text-muted-foreground">{peopleLabel(submission.memberCount)}</span>
            </button>
            <SubmissionStatusBadge status={submission.status} />
            {onMarkNotified && (
              <NotifyButton
                submission={submission}
                onMarkNotified={onMarkNotified}
                isNotifying={notifyingId === submission.id}
                className="relative z-10"
              />
            )}
          </div>
          {/* Cada dato con su etiqueta, no pegados con un punto. */}
          <dl className="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-1.5 p-3 text-sm">
            <dt className="text-muted-foreground">Código</dt>
            <dd className="text-right font-medium text-foreground tabular-nums">{submissionReferenceOf(submission.id)}</dd>
            <dt className="text-muted-foreground">{placeLabelOf(submission.neighborhood.id)}</dt>
            <dd className="justify-self-end">
              <NeighborhoodBadge neighborhood={submission.neighborhood} hasIcon={false} />
            </dd>
            <dt className="text-muted-foreground">Enviada por</dt>
            <dd className="min-w-0 truncate text-right font-medium text-foreground">{submission.submitterName}</dd>
            <dt className="text-muted-foreground">Fecha</dt>
            <dd className="text-right text-foreground">{formatDayMonth(submission.createdAt)}</dd>
            {/* Encima del botón estirado de la card: tocarlo dice qué falta sin abrir la revisión. */}
            <dt className="text-muted-foreground">Avance</dt>
            <dd className="justify-self-end">
              <CompletenessRing
                completeness={submission.completeness}
                subject={`Solicitud ${submissionReferenceOf(submission.id)}`}
                className="relative z-10"
              />
            </dd>
          </dl>
        </div>
      ))}
    </div>
  );
}
