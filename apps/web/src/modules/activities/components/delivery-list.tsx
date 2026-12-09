import { Button } from "@juveco/ui/components/button";
import { Skeleton } from "@juveco/ui/components/skeleton";
import { cn } from "@juveco/ui/lib/utils";
import { type IActivityResource, activityItemLabels } from "@juveco/shared/activities";
import {
  type IActivityDeliveryResource,
  deliverySold,
  itemsFromAmount,
} from "@juveco/shared/activity-deliveries";
import { formatSoles, roundSoles } from "@juveco/shared/money";
import { fullName } from "@juveco/shared/people";
import { Plus } from "lucide-react";

import { DetailSection } from "@/common/components/detail-section";
import RowActions, { type IRowAction } from "@/common/components/row-actions";
import { FADE_IN_CLASS } from "@/common/constants/motion";

const SKELETON_ROWS = 3;

interface IDeliveryRow {
  key: string;
  name: string;
  /** Las que se llevó; sin el dato, a cuántas equivale lo entregado. */
  itemCount: number;
  /** La cantidad salió del dinero (se muestra con «≈»). */
  isEstimated: boolean;
  sold: number;
  yape: number;
  cash: number;
  delivered: number;
  /** Vendido − entregado; nunca negativo. Sin cantidad, 0. */
  uncollected: number;
}

const toRow = (key: string, name: string, delivery: IActivityDeliveryResource, price: number): IDeliveryRow => {
  const delivered = roundSoles(delivery.yapeAmount + delivery.cashAmount);
  const sold = deliverySold(delivery.itemCount, delivered, price);
  return {
    key,
    name,
    itemCount: delivery.itemCount ?? itemsFromAmount(delivered, price),
    isEstimated: delivery.itemCount === null,
    sold,
    yape: delivery.yapeAmount,
    cash: delivery.cashAmount,
    delivered,
    uncollected: roundSoles(Math.max(sold - delivered, 0)),
  };
};

const sumRows = (rows: IDeliveryRow[]): IDeliveryRow => {
  const sum = (pick: (row: IDeliveryRow) => number) => rows.reduce((total, row) => total + pick(row), 0);
  return {
    key: "total",
    name: "Total",
    itemCount: sum((row) => row.itemCount),
    isEstimated: rows.some((row) => row.isEstimated),
    sold: roundSoles(sum((row) => row.sold)),
    yape: roundSoles(sum((row) => row.yape)),
    cash: roundSoles(sum((row) => row.cash)),
    delivered: roundSoles(sum((row) => row.delivered)),
    uncollected: roundSoles(sum((row) => row.uncollected)),
  };
};

const formatCount = (row: IDeliveryRow) => (row.isEstimated ? `≈ ${row.itemCount}` : String(row.itemCount));

interface IDeliveryListProps {
  activity: IActivityResource;
  deliveries: IActivityDeliveryResource[];
  isLoading: boolean;
  buildActions: (delivery: IActivityDeliveryResource) => IRowAction[];
  onCreate: () => void;
}

/**
 * Lo que entregó cada persona del equipo (Thony, 2026-12-08): cuántos vendió, lo vendido
 * (cantidad × precio), lo entregado por Yape y en efectivo, y lo que no cobró. Con el total al
 * final. En escritorio es una tabla; en celular, una ficha por persona.
 */
export default function DeliveryList({ activity, deliveries, isLoading, buildActions, onCreate }: IDeliveryListProps) {
  const labels = activityItemLabels[activity.type];
  const price = activity.defaultPrice;
  const rows = deliveries.map((delivery) => ({
    delivery,
    row: toRow(delivery.id, fullName(delivery.deliveredBy), delivery, price),
  }));
  const total = sumRows(rows.map(({ row }) => row));

  return (
    <DetailSection
      title="Entregas del equipo"
      isBordered
      action={
        <Button type="button" size="sm" variant="outline" onClick={onCreate}>
          <Plus />
          Agregar
        </Button>
      }
    >
      {isLoading && deliveries.length === 0 ? (
        <div className="space-y-2">
          {Array.from({ length: SKELETON_ROWS }, (_, index) => (
            <Skeleton key={index} className="h-11 w-full rounded-md" />
          ))}
        </div>
      ) : deliveries.length === 0 ? (
        <p className="py-1 text-sm text-muted-foreground">
          Todavía no hay entregas. Anota cuánto te dio cada persona y, si lo sabes, cuántas {labels.plural} se llevó.
        </p>
      ) : (
        <div className={FADE_IN_CLASS}>
          {/* Escritorio: tabla con el total al final. */}
          <table className="hidden w-full text-sm tabular-nums sm:table">
            <thead>
              <tr className="text-muted-foreground">
                <th className="pb-2 text-left font-medium">Persona</th>
                <th className="pb-2 text-right font-medium capitalize">{labels.plural}</th>
                <th className="pb-2 text-right font-medium">Vendido</th>
                <th className="pb-2 text-right font-medium">Yape</th>
                <th className="pb-2 text-right font-medium">Efectivo</th>
                <th className="pb-2 text-right font-medium">Entregado</th>
                <th className="pb-2 text-right font-medium">No cobró</th>
                <th className="w-0 pb-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map(({ delivery, row }) => (
                <tr key={row.key}>
                  <td className="py-2 pr-3 font-semibold text-foreground">{row.name}</td>
                  <AmountCells row={row} />
                  <td className="py-1 pl-3">
                    <RowActions actions={buildActions(delivery)} isBordered />
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-border font-heading font-bold">
                <td className="pt-2.5 text-foreground">{total.name}</td>
                <AmountCells row={total} isTotal />
                <td />
              </tr>
            </tfoot>
          </table>

          {/* Celular: una ficha por persona, etiqueta y valor. */}
          <ul className="-my-1 divide-y divide-border sm:hidden">
            {rows.map(({ delivery, row }) => (
              <li key={row.key} className="space-y-2 py-3">
                <div className="flex items-center gap-3">
                  <p className="min-w-0 flex-1 truncate font-semibold text-foreground">{row.name}</p>
                  <RowActions actions={buildActions(delivery)} isBordered />
                </div>
                <AmountGrid row={row} itemLabel={labels.plural} />
              </li>
            ))}
            <li className="space-y-2 py-3">
              <p className="font-heading font-bold text-foreground">{total.name}</p>
              <AmountGrid row={total} itemLabel={labels.plural} />
            </li>
          </ul>
        </div>
      )}
    </DetailSection>
  );
}

function AmountCells({ row, isTotal = false }: { row: IDeliveryRow; isTotal?: boolean }) {
  const cellClass = cn("text-right text-foreground", isTotal ? "pt-2.5" : "py-2");
  return (
    <>
      <td className={cn(cellClass, row.isEstimated && !isTotal && "text-muted-foreground")}>{formatCount(row)}</td>
      <td className={cellClass}>{formatSoles(row.sold)}</td>
      <td className={cellClass}>{formatSoles(row.yape)}</td>
      <td className={cellClass}>{formatSoles(row.cash)}</td>
      <td className={cn(cellClass, "font-semibold")}>{formatSoles(row.delivered)}</td>
      <td className={cn(cellClass, row.uncollected > 0 && "text-destructive")}>{formatSoles(row.uncollected)}</td>
    </>
  );
}

function AmountGrid({ row, itemLabel }: { row: IDeliveryRow; itemLabel: string }) {
  const items = [
    { label: itemLabel.charAt(0).toLocaleUpperCase("es") + itemLabel.slice(1), value: formatCount(row) },
    { label: "Vendido", value: formatSoles(row.sold) },
    { label: "Yape", value: formatSoles(row.yape) },
    { label: "Efectivo", value: formatSoles(row.cash) },
    { label: "Entregado", value: formatSoles(row.delivered) },
    { label: "No cobró", value: formatSoles(row.uncollected) },
  ];
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm tabular-nums">
      {items.map(({ label, value }) => (
        <div key={label} className="flex justify-between gap-2">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="font-semibold text-foreground">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
