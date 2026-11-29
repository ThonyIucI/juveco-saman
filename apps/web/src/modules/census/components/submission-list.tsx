import { Skeleton } from "@juveco/ui/components/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@juveco/ui/components/table";
import type { ICensusSubmissionResource } from "@juveco/shared/census-submissions";

import NeighborhoodBadge from "@/common/components/neighborhood-badge";
import { FADE_IN_CLASS } from "@/common/constants/motion";
import { formatDayMonth } from "@/common/utils/format-date";

import SubmissionStatusBadge from "./submission-status-badge";

const TABLE_SKELETON_ROWS = 6;
const TABLE_COLUMNS = 4;
const CARD_SKELETON_COUNT = 4;

interface ISubmissionListProps {
  submissions: ICensusSubmissionResource[];
  isLoading: boolean;
  onOpen: (submission: ICensusSubmissionResource) => void;
}

const peopleLabel = (count: number) => (count === 1 ? "1 persona" : `${count} personas`);

/* «Rosa Díaz · 29 nov»: quién la envió y cuándo. */
const sentLabel = (submission: ICensusSubmissionResource) =>
  `${submission.submitterName} · ${formatDayMonth(submission.createdAt)}`;

/**
 * Tabla de escritorio de las solicitudes: Jefe(a) (con cuántas personas) · Barrio · Enviada ·
 * Estado. Tocar la fila abre la revisión. En celular van las cards.
 */
export function SubmissionTable({ submissions, isLoading, onOpen }: ISubmissionListProps) {
  return (
    <div className="hidden overflow-hidden rounded-sm border border-border bg-card md:block">
      <Table>
        <TableHeader>
          <TableRow className="bg-muted hover:bg-muted">
            <TableHead>Jefe(a) de hogar</TableHead>
            <TableHead>Barrio</TableHead>
            <TableHead>Enviada por</TableHead>
            <TableHead>Estado</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody className={isLoading ? undefined : FADE_IN_CLASS}>
          {isLoading
            ? Array.from({ length: TABLE_SKELETON_ROWS }, (_, index) => (
                <TableRow key={index}>
                  {Array.from({ length: TABLE_COLUMNS }, (_, cell) => (
                    <TableCell key={cell}>
                      <Skeleton className="h-5 w-full max-w-28 rounded-md" />
                    </TableCell>
                  ))}
                </TableRow>
              ))
            : submissions.map((submission) => (
                <TableRow key={submission.id} className="cursor-pointer" onClick={() => onOpen(submission)}>
                  <TableCell>
                    <span className="block max-w-md truncate font-heading font-semibold text-foreground">
                      {submission.headName}
                    </span>
                    <span className="block text-sm text-muted-foreground">{peopleLabel(submission.memberCount)}</span>
                  </TableCell>
                  <TableCell>
                    <NeighborhoodBadge neighborhood={submission.neighborhood} hasIcon={false} />
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">{sentLabel(submission)}</TableCell>
                  <TableCell>
                    <SubmissionStatusBadge status={submission.status} />
                  </TableCell>
                </TableRow>
              ))}
        </TableBody>
      </Table>
    </div>
  );
}

/** Cards de las solicitudes en celular: header gris con el jefe y el estado; abajo, barrio y quién envió. */
export function SubmissionCardList({ submissions, isLoading, onOpen }: ISubmissionListProps) {
  if (isLoading) {
    return (
      <div className="space-y-3 md:hidden">
        {Array.from({ length: CARD_SKELETON_COUNT }, (_, index) => (
          <div key={index} className="overflow-hidden rounded-sm border border-border bg-card">
            <div className="space-y-2 border-b border-border bg-muted p-3">
              <Skeleton className="h-6 w-48 rounded-md" />
              <Skeleton className="h-4 w-24 rounded-md" />
            </div>
            <div className="flex justify-between gap-2 p-3">
              <Skeleton className="h-6 w-28 rounded-md" />
              <Skeleton className="h-5 w-32 rounded-md" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className={`space-y-3 md:hidden ${FADE_IN_CLASS}`}>
      {submissions.map((submission) => (
        <button
          key={submission.id}
          type="button"
          onClick={() => onOpen(submission)}
          className="block w-full cursor-pointer overflow-hidden rounded-sm border border-border bg-card text-left transition-colors outline-none hover:border-primary/40 focus-visible:ring-4 focus-visible:ring-ring/30"
        >
          <div className="flex items-start gap-2 border-b border-border bg-muted p-3">
            <div className="min-w-0 flex-1">
              <p className="line-clamp-2 font-heading text-lg font-semibold wrap-anywhere text-foreground">
                {submission.headName}
              </p>
              <p className="text-sm text-muted-foreground">{peopleLabel(submission.memberCount)}</p>
            </div>
            <SubmissionStatusBadge status={submission.status} />
          </div>
          <div className="flex items-center justify-between gap-2 p-3">
            <NeighborhoodBadge neighborhood={submission.neighborhood} hasIcon={false} />
            <span className="truncate text-sm text-muted-foreground">{sentLabel(submission)}</span>
          </div>
        </button>
      ))}
    </div>
  );
}
