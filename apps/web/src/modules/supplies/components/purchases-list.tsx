import { IconButton } from "@juveco/ui/components/icon-button";
import { cn } from "@juveco/ui/lib/utils";
import { formatQuantity } from "@juveco/shared/articles";
import { formatSoles } from "@juveco/shared/money";
import { fullName, shortName } from "@juveco/shared/people";
import type { IPurchaseLineResource, IPurchaseResource } from "@juveco/shared/supplies";
import { ChevronDown } from "lucide-react";
import { useState } from "react";

import PersonAvatarHint from "@/common/components/person-avatar-hint";
import RowActions, { type IRowAction } from "@/common/components/row-actions";
import { formatShortDate } from "@/common/utils/format-date";

/* Chevron · Fecha · Compró · Total · acciones: la misma grilla en el encabezado y en cada fila. */
const ROW_GRID = "grid grid-cols-[2rem_minmax(0,1fr)_auto_auto_4.5rem] items-center gap-x-3 px-3 md:grid-cols-[2rem_8rem_minmax(0,1fr)_8rem_4.5rem]";

/* Columnas del detalle. Con poco ancho (de la caja, no de la pantalla) cantidad y precio pasan
   debajo del artículo, como subcelda. */
const SUB_HEAD = "py-1.5 text-xs font-medium text-muted-foreground";
const NUMERIC_CELL = "hidden whitespace-nowrap py-1.5 pl-3 text-right tabular-nums @md:table-cell";

interface IPurchasesListProps {
  purchases: IPurchaseResource[];
  /** `null` cerrado el proyecto o la actividad: no hay acciones. */
  buildActions: ((purchase: IPurchaseResource) => IRowAction[]) | null;
}

/**
 * Compras desplegables, como la tabla de aportes (Thony, 2026-12-09): cada fila dice cuándo, quién
 * compró y el total; al abrirla sale la boleta con Artículo, Cant., P. unit. y Total. Un mismo
 * artículo puede ir en varias líneas con distinto precio y todas suman.
 */
export default function PurchasesList({ purchases, buildActions }: IPurchasesListProps) {
  const [openIds, setOpenIds] = useState<ReadonlySet<string>>(() => new Set());

  const toggle = (id: string) =>
    setOpenIds((current) => {
      const next = new Set(current);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });

  return (
    <div className="overflow-hidden rounded-sm border border-border bg-card text-sm font-normal">
      <div className={cn(ROW_GRID, "hidden h-10 border-b border-border bg-secondary font-medium text-foreground md:grid")}>
        <span />
        <span>Fecha</span>
        <span>Compró</span>
        <span className="text-right">Total</span>
        <span />
      </div>

      {purchases.map((purchase) => (
        <PurchaseRow
          key={purchase.id}
          purchase={purchase}
          isOpen={openIds.has(purchase.id)}
          actions={buildActions ? buildActions(purchase) : null}
          onToggle={() => toggle(purchase.id)}
        />
      ))}
    </div>
  );
}

interface IPurchaseRowProps {
  purchase: IPurchaseResource;
  isOpen: boolean;
  actions: IRowAction[] | null;
  onToggle: () => void;
}

function PurchaseRow({ purchase, isOpen, actions, onToggle }: IPurchaseRowProps) {
  const buyer = fullName(purchase.purchasedBy);
  return (
    <div className={cn("border-b border-border last:border-b-0", isOpen && "bg-muted/50")}>
      <div className={cn(ROW_GRID, "cursor-pointer py-2")} onClick={onToggle}>
        <IconButton
          label={isOpen ? "Ocultar detalle" : "Ver detalle"}
          size="sm"
          isBordered
          aria-expanded={isOpen}
          onClick={(event) => {
            event.stopPropagation();
            onToggle();
          }}
        >
          <ChevronDown className={cn("transition-transform", isOpen && "rotate-180")} />
        </IconButton>
        <span className="text-foreground tabular-nums">{formatShortDate(purchase.purchasedOn)}</span>
        <span className="flex min-w-0 items-center gap-2">
          <PersonAvatarHint name={buyer} />
          <span className="hidden truncate text-foreground md:inline">{shortName(purchase.purchasedBy)}</span>
        </span>
        <span className="text-right font-medium text-foreground tabular-nums">
          {formatSoles(purchase.total)}
        </span>
        <div className="flex justify-end" onClick={(event) => event.stopPropagation()}>
          {actions && <RowActions actions={actions} isBordered />}
        </div>
      </div>

      {isOpen && (
        <div className="px-3 pb-3">
          <PurchaseDetail purchase={purchase} />
        </div>
      )}
    </div>
  );
}

/* La boleta: una línea por artículo y, abajo, quién compró (en celular no cabe en la fila) y la nota. */
function PurchaseDetail({ purchase }: { purchase: IPurchaseResource }) {
  return (
    <div className="@container overflow-hidden rounded-sm border border-border bg-card px-3">
      <table className="w-full">
        <thead>
          <tr>
            <th className={cn(SUB_HEAD, "pr-3 text-left")}>Artículo</th>
            <th className={cn(SUB_HEAD, NUMERIC_CELL)}>Cant.</th>
            <th className={cn(SUB_HEAD, NUMERIC_CELL)}>P. unit.</th>
            <th className={cn(SUB_HEAD, "pl-3 text-right")}>Total</th>
          </tr>
        </thead>
        <tbody className="border-t border-border">
          {purchase.lines.map((line) => (
            <PurchaseLineRow key={line.id} line={line} />
          ))}
        </tbody>
      </table>

      <dl className="grid grid-cols-[max-content_minmax(0,1fr)] gap-x-3 gap-y-0.5 border-t border-border py-2 text-xs md:hidden">
        <dt className="text-muted-foreground">Compró</dt>
        <dd className="text-foreground">{fullName(purchase.purchasedBy)}</dd>
      </dl>
      {purchase.note && (
        <p className="border-t border-border py-2 text-xs wrap-break-word text-muted-foreground">Nota: {purchase.note}</p>
      )}
    </div>
  );
}

function PurchaseLineRow({ line }: { line: IPurchaseLineResource }) {
  const quantity = formatQuantity(line.quantity, line.article.unit);
  return (
    <tr className="border-t border-border/60 first:border-t-0">
      <td className="py-1.5 pr-3 text-foreground">
        {line.article.name}
        <p className="text-xs text-muted-foreground tabular-nums @md:hidden">
          {quantity} × {formatSoles(line.unitPrice)}
        </p>
      </td>
      <td className={NUMERIC_CELL}>{quantity}</td>
      <td className={NUMERIC_CELL}>{formatSoles(line.unitPrice)}</td>
      <td className="whitespace-nowrap py-1.5 pl-3 text-right align-top text-foreground tabular-nums">
        {formatSoles(line.amount)}
      </td>
    </tr>
  );
}
