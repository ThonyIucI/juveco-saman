import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@juveco/ui/components/table";
import { cn } from "@juveco/ui/lib/utils";
import { formatQuantity } from "@juveco/shared/articles";
import { formatSoles } from "@juveco/shared/money";
import { fullName } from "@juveco/shared/people";
import type { IPurchaseResource } from "@juveco/shared/supplies";

import PersonAvatarHint from "@/common/components/person-avatar-hint";
import RowActions, { type IRowAction } from "@/common/components/row-actions";
import { formatShortDate } from "@/common/utils/format-date";

const HEAD = "h-10 text-sm font-medium normal-case tracking-normal text-foreground";
const HEAD_ROW = "bg-secondary hover:bg-secondary";

interface IPurchasesListProps {
  purchases: IPurchaseResource[];
  /** `null` con el proyecto cerrado: no hay acciones. */
  buildActions: ((purchase: IPurchaseResource) => IRowAction[]) | null;
}

/* Cada cosa de la boleta: «Azúcar: 5 kg × S/ 4.20». */
function PurchaseLines({ purchase }: { purchase: IPurchaseResource }) {
  return (
    <ul className="space-y-0.5">
      {purchase.lines.map((line) => (
        <li key={line.id}>
          <span className="text-muted-foreground">{line.article.name}:</span>{" "}
          <span className="text-foreground tabular-nums">
            {formatQuantity(line.quantity, line.article.unit)} × {formatSoles(line.unitPrice)}
          </span>
        </li>
      ))}
    </ul>
  );
}

/**
 * Las compras del proyecto como boletas (acordado 2026-12-09): fecha, quién compró (iniciales),
 * para qué, lo comprado y el total. En escritorio una tabla; en celular, cards.
 */
export default function PurchasesList({ purchases, buildActions }: IPurchasesListProps) {
  return (
    <>
      <div className="hidden overflow-hidden rounded-sm border border-border bg-card font-normal md:block">
        <Table>
          <TableHeader>
            <TableRow className={HEAD_ROW}>
              <TableHead className={HEAD}>Fecha</TableHead>
              <TableHead className={HEAD}>Compró</TableHead>
              <TableHead className={HEAD}>Para</TableHead>
              <TableHead className={HEAD}>Artículos</TableHead>
              <TableHead className={cn(HEAD, "text-right")}>Total</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {purchases.map((purchase) => (
              <TableRow key={purchase.id}>
                <TableCell className="align-top text-foreground tabular-nums">{formatShortDate(purchase.purchasedOn)}</TableCell>
                <TableCell className="align-top">
                  <PersonAvatarHint name={fullName(purchase.purchasedBy)} />
                </TableCell>
                <TableCell className="align-top text-foreground">{purchase.activity?.name ?? "Proyecto"}</TableCell>
                <TableCell className="align-top">
                  <PurchaseLines purchase={purchase} />
                  {purchase.note && <p className="mt-1 text-xs text-muted-foreground">Nota: {purchase.note}</p>}
                </TableCell>
                <TableCell className="text-right align-top font-medium text-foreground tabular-nums">
                  {formatSoles(purchase.total)}
                </TableCell>
                <TableCell className="w-16 text-right align-top">
                  {buildActions && (
                    <div className="flex justify-end">
                      <RowActions actions={buildActions(purchase)} isBordered />
                    </div>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <div className="space-y-2 font-normal md:hidden">
        {purchases.map((purchase) => (
          <article key={purchase.id} className="rounded-sm border border-border bg-card p-3 text-sm">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-medium text-foreground tabular-nums">{formatSoles(purchase.total)}</p>
                <p className="text-xs text-muted-foreground">
                  {formatShortDate(purchase.purchasedOn)}, {purchase.activity?.name ?? "Proyecto"}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <PersonAvatarHint name={fullName(purchase.purchasedBy)} />
                {buildActions && <RowActions actions={buildActions(purchase)} isBordered />}
              </div>
            </div>
            <div className="mt-2">
              <PurchaseLines purchase={purchase} />
            </div>
            {purchase.note && <p className="mt-1 text-xs text-muted-foreground">Nota: {purchase.note}</p>}
          </article>
        ))}
      </div>
    </>
  );
}
