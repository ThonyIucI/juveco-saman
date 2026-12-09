import { IconButton } from "@juveco/ui/components/icon-button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@juveco/ui/components/table";
import { cn } from "@juveco/ui/lib/utils";
import type { IContributionResource } from "@juveco/shared/contributions";
import { formatSoles } from "@juveco/shared/money";
import { shortName } from "@juveco/shared/people";
import { ChevronDown, UserRound } from "lucide-react";
import { Fragment } from "react";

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

/* Las celdas de la tabla de adentro, más bajas que las de los aportantes. */
const SUB_CELL = "py-2 align-top";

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
 * una fila por aportante con lo que dio; al abrirla, una tabla con cada aporte y cada cosa que
 * llegó. En celular van las cards.
 */
export default function ContributionsTable({
  groups,
  openKeys,
  onToggle,
  buildGroupActions,
  buildContributionActions,
}: IContributionsTableProps) {
  return (
    <div className="hidden overflow-hidden rounded-sm border border-border bg-card md:block">
      <Table>
        <TableHeader>
          <TableRow className="bg-muted hover:bg-muted">
            <TableHead className="w-14" />
            <TableHead>Aportante</TableHead>
            <TableHead className="text-right">Dinero</TableHead>
            <TableHead>Artículos y apoyos</TableHead>
            <TableHead>Oficios pendientes</TableHead>
            <TableHead />
          </TableRow>
        </TableHeader>
        <TableBody>
          {groups.map((group) => {
            const isOpen = openKeys.has(group.key);
            return (
              <Fragment key={group.key}>
                <TableRow className="cursor-pointer" onClick={() => onToggle(group.key)}>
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
                  <TableCell className="text-right font-semibold tabular-nums">
                    {group.money > 0 ? formatSoles(group.money) : "-"}
                  </TableCell>
                  <TableCell>
                    {group.articles.length > 0 ? (
                      <ul className="space-y-0.5">
                        {group.articles.map((article) => (
                          <li key={article.id}>
                            <span className="text-muted-foreground">{article.name}:</span>{" "}
                            <span className="font-semibold tabular-nums">{givenText(article)}</span>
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
                  <TableRow className="hover:bg-transparent">
                    <TableCell colSpan={COLUMN_COUNT} className="bg-muted/30 p-0">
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
        <span className="block truncate font-heading font-semibold text-foreground">{titleOf(group)}</span>
        {group.organization && (
          <span className="block truncate text-sm text-muted-foreground">A cargo de {group.personName}</span>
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
  Una fila por cosa que llegó. Para, oficio y acciones son del aporte: ocupan todas sus filas.
  Un oficio sin nada recibido va en una sola fila.
*/
function ContributionsSubTable({ contributions, buildActions }: IContributionsSubTableProps) {
  return (
    <Table>
      <TableHeader>
        <TableRow className="bg-muted hover:bg-muted">
          <TableHead className="pl-14">Para</TableHead>
          <TableHead>Aporte</TableHead>
          <TableHead className="text-right">Cantidad</TableHead>
          <TableHead>Fecha</TableHead>
          <TableHead>Encargado</TableHead>
          <TableHead>Oficio</TableHead>
          <TableHead />
        </TableRow>
      </TableHeader>
      <TableBody>
        {contributions.map((contribution) => {
          const rowSpan = Math.max(contribution.lines.length, 1);
          const sharedCells = {
            para: (
              <TableCell rowSpan={rowSpan} className={cn(SUB_CELL, "pl-14")}>
                <span className="block">{contribution.activity?.name ?? "El proyecto en general"}</span>
                {contribution.note && (
                  <span className="block max-w-64 text-sm wrap-break-word text-muted-foreground">
                    {contribution.note}
                  </span>
                )}
              </TableCell>
            ),
            letter: (
              <TableCell rowSpan={rowSpan} className={SUB_CELL}>
                {contribution.hasLetter ? <ContributionStatusBadge status={contribution.status} /> : "Sin oficio"}
                {contribution.follower && (
                  <span className="mt-0.5 block text-sm text-muted-foreground">
                    Seguimiento: {shortName(contribution.follower)}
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

          if (contribution.lines.length === 0) {
            return (
              <TableRow key={contribution.id} className="hover:bg-transparent">
                {sharedCells.para}
                <TableCell colSpan={4} className={cn(SUB_CELL, "text-muted-foreground")}>
                  Todavía no llega nada
                </TableCell>
                {sharedCells.letter}
                {sharedCells.actions}
              </TableRow>
            );
          }

          return contribution.lines.map((line, index) => (
            <TableRow key={line.id} className="hover:bg-transparent">
              {index === 0 && sharedCells.para}
              <TableCell className={SUB_CELL}>{lineWhatText(line)}</TableCell>
              <TableCell className={cn(SUB_CELL, "text-right font-semibold tabular-nums")}>
                {lineAmountText(line)}
              </TableCell>
              <TableCell className={cn(SUB_CELL, "tabular-nums")}>{formatShortDate(line.receivedOn)}</TableCell>
              <TableCell className={SUB_CELL}>{shortName(line.receivedBy)}</TableCell>
              {index === 0 && sharedCells.letter}
              {index === 0 && sharedCells.actions}
            </TableRow>
          ));
        })}
      </TableBody>
    </Table>
  );
}
