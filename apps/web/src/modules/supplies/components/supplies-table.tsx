import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@juveco/ui/components/table";
import { cn } from "@juveco/ui/lib/utils";
import { formatQuantity } from "@juveco/shared/articles";
import { formatSoles } from "@juveco/shared/money";
import type { ISupplyRow } from "@juveco/shared/supplies";

import RowActions, { type IRowAction } from "@/common/components/row-actions";

/* Encabezado como las tablas de aportes: 14px, 500, tinta y fondo celeste. Valores en 400. */
const HEAD = "h-10 text-sm font-medium normal-case tracking-normal text-foreground";
const HEAD_ROW = "bg-secondary hover:bg-secondary";

/* Una cantidad o «-» si no hay nada: menos ruido que «0 kg». */
const quantityText = (quantity: number | null, row: ISupplyRow) =>
  quantity ? formatQuantity(quantity, row.article.unit) : "-";

/* Igual con los soles: sin costo anotado o sin nada por gastar, «-». */
const solesText = (amount: number | null) => (amount ? formatSoles(amount) : "-");

interface ISuppliesTableProps {
  rows: ISupplyRow[];
  /** `null` con el proyecto cerrado: no hay acciones. */
  buildActions: ((row: ISupplyRow) => IRowAction[]) | null;
}

/** Lo que falta en rojo; completo, «-». Sin «necesitamos» no se sabe y también va «-». */
function MissingText({ row }: { row: ISupplyRow }) {
  const missing = row.missingQuantity;
  return (
    <span className={cn("tabular-nums", missing ? "font-medium text-destructive" : "text-foreground")}>
      {quantityText(missing, row)}
    </span>
  );
}

/**
 * El presupuesto por artículo o servicio (acordado 2026-12-09): lo que se necesita, lo que había,
 * lo donado, lo comprado, lo que falta, el costo unitario estimado y lo que falta gastar. En
 * escritorio una tabla; en celular, cards.
 */
export default function SuppliesTable({ rows, buildActions }: ISuppliesTableProps) {
  return (
    <>
      <div className="hidden overflow-hidden rounded-sm border border-border bg-card font-normal md:block">
        <Table>
          <TableHeader>
            <TableRow className={HEAD_ROW}>
              <TableHead className={HEAD}>Artículo</TableHead>
              <TableHead className={cn(HEAD, "text-right")}>Necesitamos</TableHead>
              <TableHead className={cn(HEAD, "text-right")}>Había</TableHead>
              <TableHead className={cn(HEAD, "text-right")}>Donado</TableHead>
              <TableHead className={cn(HEAD, "text-right")}>Comprado</TableHead>
              <TableHead className={cn(HEAD, "text-right")}>Falta</TableHead>
              <TableHead className={cn(HEAD, "text-right")}>Costo unit.</TableHead>
              <TableHead className={cn(HEAD, "text-right")}>Por gastar</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.article.id}>
                <TableCell className="font-medium text-foreground">{row.article.name}</TableCell>
                <TableCell className="text-right text-foreground tabular-nums">
                  {quantityText(row.neededQuantity, row)}
                </TableCell>
                <TableCell className="text-right text-foreground tabular-nums">
                  {quantityText(row.initialQuantity, row)}
                </TableCell>
                <TableCell className="text-right text-foreground tabular-nums">
                  {quantityText(row.donatedQuantity, row)}
                </TableCell>
                <TableCell className="text-right text-foreground tabular-nums">
                  {quantityText(row.purchasedQuantity, row)}
                </TableCell>
                <TableCell className="text-right">
                  <MissingText row={row} />
                </TableCell>
                <TableCell className="text-right whitespace-nowrap text-foreground tabular-nums">
                  {solesText(row.estimatedUnitPrice)}
                </TableCell>
                <TableCell className="text-right whitespace-nowrap text-foreground tabular-nums">
                  {solesText(row.remainingAmount)}
                </TableCell>
                <TableCell className="w-16 text-right">
                  {buildActions && (
                    <div className="flex justify-end">
                      <RowActions actions={buildActions(row)} isBordered />
                    </div>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <div className="space-y-2 font-normal md:hidden">
        {rows.map((row) => (
          <article key={row.article.id} className="rounded-sm border border-border bg-card p-3">
            <div className="flex items-start justify-between gap-2">
              <p className="font-medium text-foreground">{row.article.name}</p>
              {buildActions && <RowActions actions={buildActions(row)} isBordered />}
            </div>
            <dl className="mt-2 grid grid-cols-3 gap-x-3 gap-y-2 text-sm">
              <div>
                <dt className="text-muted-foreground">Necesitamos</dt>
                <dd className="text-foreground tabular-nums">{quantityText(row.neededQuantity, row)}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Había</dt>
                <dd className="text-foreground tabular-nums">{quantityText(row.initialQuantity, row)}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Donado</dt>
                <dd className="text-foreground tabular-nums">{quantityText(row.donatedQuantity, row)}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Comprado</dt>
                <dd className="text-foreground tabular-nums">{quantityText(row.purchasedQuantity, row)}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Falta</dt>
                <dd>
                  <MissingText row={row} />
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Costo unit.</dt>
                <dd className="text-foreground tabular-nums">{solesText(row.estimatedUnitPrice)}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Por gastar</dt>
                <dd className="text-foreground tabular-nums">{solesText(row.remainingAmount)}</dd>
              </div>
            </dl>
          </article>
        ))}
      </div>
    </>
  );
}
