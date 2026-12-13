import { Skeleton } from "@juveco/ui/components/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@juveco/ui/components/table";
import type { IDwellingResource } from "@juveco/shared/dwellings";
import type { ReactNode } from "react";

import CompletenessRing from "@/common/components/completeness-ring";
import NeighborhoodBadge from "@/common/components/neighborhood-badge";
import RowActions, { type IRowAction } from "@/common/components/row-actions";
import { FADE_IN_CLASS } from "@/common/constants/motion";
import { formatTableDate, formatTableTime } from "@/common/utils/format-date";
import { DwellingResponsibleAvatar } from "@/modules/census/components/census-history";
import { dwellingCountsLabel, headNamesLabel } from "@/modules/dwellings/utils/dwellings";

import DwellingStatusBadge from "./dwelling-status-badge";
import FollowUpStatusBadge from "./follow-up-status-badge";

const SKELETON_COUNT = 6;
const COLUMN_COUNT = 8;

/**
 * Cuándo se registró y quién se responsabiliza, en iniciales con su historia en la burbuja, como el
 * historial de id-pos (Thony, 2026-12-13). Sin responsable (las antiguas del panel), un guion.
 */
function RegisteredCell({ dwelling }: { dwelling: IDwellingResource }) {
  return (
    <div className="flex items-center gap-3">
      <span className="text-xs leading-tight whitespace-nowrap text-muted-foreground tabular-nums">
        <span className="block">{formatTableDate(dwelling.createdAt)}</span>
        <span className="block">{formatTableTime(dwelling.createdAt)}</span>
      </span>
      {dwelling.registeredByName ? (
        <DwellingResponsibleAvatar dwelling={dwelling} />
      ) : (
        <span aria-label="Sin responsable" className="flex size-7 shrink-0 items-center justify-center text-muted-foreground">
          -
        </span>
      )}
      {/* La rayita corta que la separa del código, como en la referencia (no un borde de columna). */}
      <span aria-hidden className="h-9 w-px bg-border" />
    </div>
  );
}

interface IDwellingTableProps {
  dwellings: IDwellingResource[];
  isLoading: boolean;
  buildActions: (dwelling: IDwellingResource) => IRowAction[];
  onOpen: (dwelling: IDwellingResource) => void;
  /** El paginado, dentro de la card. */
  footer?: ReactNode;
}

/**
 * Tabla de escritorio de las viviendas: registro sin título (fecha y responsable) · Código · Avance · Jefes (con familias y personas debajo) ·
 * Barrio · Daño · Estado (con la muni) · acciones con borde. En celular van las cards. Tocar la fila abre la vivienda.
 */
export default function DwellingTable({ dwellings, isLoading, buildActions, onOpen, footer }: IDwellingTableProps) {
  return (
    <div className="hidden overflow-hidden rounded-sm border border-border bg-card md:block">
      <Table>
        <TableHeader>
          <TableRow className="bg-muted hover:bg-muted">
            {/* Sin título, como la de acciones: la fecha y las iniciales se explican solas. */}
            <TableHead className="w-px" />
            <TableHead className="w-px">Avance</TableHead>
            <TableHead className="w-px whitespace-nowrap">Código</TableHead>
            <TableHead>Familias</TableHead>
            <TableHead>Barrio</TableHead>
            <TableHead>Daño</TableHead>
            <TableHead>Estado</TableHead>
            <TableHead />
          </TableRow>
        </TableHeader>
        <TableBody className={isLoading ? undefined : FADE_IN_CLASS}>
          {isLoading
            ? Array.from({ length: SKELETON_COUNT }, (_, index) => (
                <TableRow key={index}>
                  {Array.from({ length: COLUMN_COUNT }, (_, cell) => (
                    <TableCell key={cell}>
                      <Skeleton className="h-5 w-full max-w-28 rounded-md" />
                    </TableCell>
                  ))}
                </TableRow>
              ))
            : dwellings.map((dwelling) => (
                <TableRow key={dwelling.id} className="cursor-pointer" onClick={() => onOpen(dwelling)}>
                  <TableCell className="w-px">
                    <RegisteredCell dwelling={dwelling} />
                  </TableCell>
                  <TableCell className="w-px">
                    <CompletenessRing
                      completeness={dwelling.completeness}
                      subject={`Vivienda ${dwelling.code}`}
                      className="justify-center"
                    />
                  </TableCell>
                  <TableCell className="w-px whitespace-nowrap">
                    <span className="font-mono text-base font-semibold text-primary tabular-nums">
                      {dwelling.code}
                    </span>
                  </TableCell>
                  <TableCell>
                    <span className="block max-w-md truncate font-heading font-semibold text-foreground">
                      {headNamesLabel(dwelling)}
                    </span>
                    {dwelling.familyCount > 0 && (
                      <span className="block text-sm text-muted-foreground">{dwellingCountsLabel(dwelling)}</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <NeighborhoodBadge neighborhood={dwelling.neighborhood} hasIcon={false} />
                  </TableCell>
                  <TableCell>
                    <DwellingStatusBadge status={dwelling.status} />
                  </TableCell>
                  <TableCell>
                    <FollowUpStatusBadge dwelling={dwelling} />
                  </TableCell>
                  <TableCell className="text-right">
                    {/* Una rayita del alto de los botones los separa de los datos de la fila. */}
                    <div className="flex items-center justify-end gap-3">
                      <span aria-hidden className="h-9 w-px bg-border" />
                      <RowActions actions={buildActions(dwelling)} isBordered />
                    </div>
                  </TableCell>
                </TableRow>
              ))}
        </TableBody>
      </Table>
      {/* El pie con el mismo aire que la tabla de usuarios: línea arriba y su padding. */}
      {footer && <div className="border-t border-border/60 px-5 py-3">{footer}</div>}
    </div>
  );
}
