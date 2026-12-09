import { IconButton } from "@juveco/ui/components/icon-button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@juveco/ui/components/table";
import { cn } from "@juveco/ui/lib/utils";
import type { IContributionResource } from "@juveco/shared/contributions";
import { formatSoles } from "@juveco/shared/money";
import { fullName, shortName } from "@juveco/shared/people";
import { ArrowRight, ChevronDown, UserRound } from "lucide-react";
import { Fragment } from "react";

import PersonAvatarHint from "@/common/components/person-avatar-hint";
import RowActions, { type IRowAction } from "@/common/components/row-actions";
import { formatShortDate } from "@/common/utils/format-date";
import {
  type IContributorGroup,
  givenText,
  lineAmountText,
  lineWhatText,
  titleOf,
} from "@/modules/contributions/utils/contributor-groups";

import ContributionStatusBadge from "./contribution-status-badge";
import { organizationIconOf } from "./user-organizations-section";

const COLUMN_COUNT = 6;

/*
  Pesos como las tablas de id-pos (Thony, 2026-12-09): encabezado en 500 y tinta, sin mayúsculas;
  valores en 400; solo el nombre del aportante en 500.
*/
const HEAD = "h-10 text-sm font-medium normal-case tracking-normal text-foreground";
const HEAD_ROW = "bg-secondary hover:bg-secondary";

/*
  La tabla de adentro se lee como detalle, no como otra tabla del mismo nivel (Thony, 2026-12-09):
  va dentro de un panel gris, en una caja blanca con borde, con encabezado de 12px gris y celdas
  más bajas. Sus columnas tienen ancho fijo para que dos aportantes abiertos queden alineados.
*/
const SUB_HEAD = "h-8 px-3 text-xs font-medium normal-case tracking-normal text-muted-foreground";
const SUB_CELL = "px-3 py-2 align-top";

interface IContributionsTableProps {
  groups: IContributorGroup[];
  openKeys: ReadonlySet<string>;
  onToggle: (key: string) => void;
  /** `null` con el proyecto cerrado: no hay acciones. */
  buildGroupActions: ((group: IContributorGroup) => IRowAction[]) | null;
  buildContributionActions: ((contribution: IContributionResource) => IRowAction[]) | null;
}

/**
 * Tabla de escritorio de aportes, desplegable como las de zonas de id-pos (Thony, 2026-12-09):
 * una fila por aportante con lo que dio; al abrirla, una tabla con cada cosa que llegó.
 * En celular van las cards.
 */
export default function ContributionsTable({
  groups,
  openKeys,
  onToggle,
  buildGroupActions,
  buildContributionActions,
}: IContributionsTableProps) {
  return (
    /*
      `font-normal`: el body de la app va en 500 y las celdas lo heredaban, así que encabezado y
      filas se veían igual de pesados. Valores en 400; encabezados y nombre del aportante en 500.
    */
    <div className="hidden overflow-hidden rounded-sm border border-border bg-card font-normal md:block">
      <Table>
        <TableHeader>
          <TableRow className={HEAD_ROW}>
            <TableHead className="w-14" />
            <TableHead className={HEAD}>Aportante</TableHead>
            <TableHead className={cn(HEAD, "text-right")}>Dinero</TableHead>
            <TableHead className={HEAD}>Artículos y apoyos</TableHead>
            <TableHead className={HEAD}>Oficios pendientes</TableHead>
            <TableHead />
          </TableRow>
        </TableHeader>
        <TableBody>
          {groups.map((group) => {
            const isOpen = openKeys.has(group.key);
            return (
              <Fragment key={group.key}>
                <TableRow
                  className={cn("cursor-pointer", isOpen && "border-b-0 bg-muted/50 hover:bg-muted/50")}
                  onClick={() => onToggle(group.key)}
                >
                  <TableCell>
                    <IconButton
                      label={isOpen ? "Ocultar aportes" : "Ver aportes"}
                      size="sm"
                      isBordered
                      aria-expanded={isOpen}
                      onClick={(event) => {
                        event.stopPropagation();
                        onToggle(group.key);
                      }}
                    >
                      <ChevronDown className={cn("transition-transform", isOpen && "rotate-180")} />
                    </IconButton>
                  </TableCell>
                  <TableCell>
                    <ContributorName group={group} />
                  </TableCell>
                  <TableCell className="text-right text-foreground tabular-nums">
                    {group.money > 0 ? formatSoles(group.money) : "-"}
                  </TableCell>
                  <TableCell>
                    {group.articles.length > 0 ? (
                      <ul className="space-y-0.5">
                        {group.articles.map((article) => (
                          <li key={article.id}>
                            <span className="text-muted-foreground">{article.name}:</span>{" "}
                            <span className="text-foreground tabular-nums">{givenText(article)}</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      "-"
                    )}
                  </TableCell>
                  <TableCell>
                    {group.pendingStatuses.length > 0 ? (
                      <span className="flex flex-wrap gap-1">
                        {group.pendingStatuses.map((status, index) => (
                          <ContributionStatusBadge key={`${status}-${index}`} status={status} />
                        ))}
                      </span>
                    ) : (
                      "-"
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    {buildGroupActions && (
                      <div className="flex justify-end">
                        <RowActions actions={buildGroupActions(group)} isBordered />
                      </div>
                    )}
                  </TableCell>
                </TableRow>

                {isOpen && (
                  <TableRow className="bg-muted/50 hover:bg-muted/50">
                    {/* El panel empieza donde empieza «Aportante»: se ve que cuelga de esa fila. */}
                    <TableCell colSpan={COLUMN_COUNT} className="pt-0 pr-5 pb-4 pl-19">
                      <ContributionsSubTable
                        contributions={group.contributions}
                        buildActions={buildContributionActions}
                      />
                    </TableCell>
                  </TableRow>
                )}
              </Fragment>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}

function ContributorName({ group }: { group: IContributorGroup }) {
  const Icon = group.organization ? organizationIconOf(group.organization) : UserRound;
  return (
    <span className="flex items-center gap-2">
      <Icon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      <span className="min-w-0">
        <span className="block truncate font-medium text-foreground">{titleOf(group)}</span>
        {group.organization && (
          <span className="block truncate text-xs text-muted-foreground">de {group.personName}</span>
        )}
      </span>
    </span>
  );
}

interface IContributionsSubTableProps {
  contributions: IContributionResource[];
  buildActions: ((contribution: IContributionResource) => IRowAction[]) | null;
}

/*
  Una fila por cosa que llegó. Oficio y acciones son del aporte: ocupan todas sus filas, y cada
  aporte va en su propio grupo de filas con una sola raya debajo (sin rayas cortadas por el
  rowSpan). Un oficio sin nada recibido va en una sola fila. «Para» queda oculto por ahora y los
  encabezados son los nombres que puso Thony (2026-12-09).
*/
function ContributionsSubTable({ contributions, buildActions }: IContributionsSubTableProps) {
  return (
    <div className="overflow-hidden rounded-sm border border-border bg-card">
      <Table className="table-fixed">
        <colgroup>
          <col />
          <col className="w-28" />
          <col className="w-32" />
          <col className="w-44" />
          <col className="w-52" />
          <col className="w-16" />
        </colgroup>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead className={SUB_HEAD}>Aporte</TableHead>
            <TableHead className={cn(SUB_HEAD, "text-right")}>Cantidad</TableHead>
            <TableHead className={SUB_HEAD}>Fecha</TableHead>
            <TableHead className={SUB_HEAD}>Encargado</TableHead>
            <TableHead className={SUB_HEAD}>Oficio</TableHead>
            <TableHead className={SUB_HEAD} />
          </TableRow>
        </TableHeader>
        {contributions.map((contribution) => {
          const rowSpan = Math.max(contribution.lines.length, 1);
          const sharedCells = {
            letter: (
              <TableCell rowSpan={rowSpan} className={SUB_CELL}>
                {/* «Estado → iniciales» de quien hace seguimiento: sin segunda línea (Thony, 2026-12-09). */}
                <span className="flex items-center gap-1.5">
                  {contribution.hasLetter ? <ContributionStatusBadge status={contribution.status} /> : "-"}
                  {contribution.follower && (
                    <ArrowRight aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
                  )}
                  {contribution.follower && (
                    <PersonAvatarHint
                      name={fullName(contribution.follower)}
                      hint={`Seguimiento: ${fullName(contribution.follower)}`}
                    />
                  )}
                </span>
                {contribution.note && (
                  <span className="mt-0.5 block max-w-64 text-xs wrap-break-word text-muted-foreground">
                    Nota: {contribution.note}
                  </span>
                )}
              </TableCell>
            ),
            actions: (
              <TableCell rowSpan={rowSpan} className={cn(SUB_CELL, "text-right")}>
                {buildActions && (
                  <div className="flex justify-end">
                    <RowActions actions={buildActions(contribution)} isBordered />
                  </div>
                )}
              </TableCell>
            ),
          };

          return (
            <tbody key={contribution.id} className="border-b border-border/60 text-foreground last:border-b-0">
              {contribution.lines.length === 0 ? (
                <tr>
                  <TableCell colSpan={4} className={cn(SUB_CELL, "text-muted-foreground")}>
                    Todavía no llega nada
                  </TableCell>
                  {sharedCells.letter}
                  {sharedCells.actions}
                </tr>
              ) : (
                contribution.lines.map((line, index) => (
                  <tr key={line.id}>
                    <TableCell className={cn(SUB_CELL, "truncate")}>{lineWhatText(line)}</TableCell>
                    <TableCell className={cn(SUB_CELL, "text-right tabular-nums")}>{lineAmountText(line)}</TableCell>
                    <TableCell className={cn(SUB_CELL, "tabular-nums")}>{formatShortDate(line.receivedOn)}</TableCell>
                    <TableCell className={cn(SUB_CELL, "truncate")}>{shortName(line.receivedBy)}</TableCell>
                    {index === 0 && sharedCells.letter}
                    {index === 0 && sharedCells.actions}
                  </tr>
                ))
              )}
            </tbody>
          );
        })}
      </Table>
    </div>
  );
}
