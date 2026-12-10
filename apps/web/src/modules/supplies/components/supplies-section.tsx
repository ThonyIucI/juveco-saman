import { Button } from "@juveco/ui/components/button";
import { Skeleton } from "@juveco/ui/components/skeleton";
import { formatSoles } from "@juveco/shared/money";
import type { IPurchaseInput, IPurchaseResource, ISupplyRow, ISupplyTotals } from "@juveco/shared/supplies";
import { Package, Pencil, Plus, ReceiptText, Trash2 } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";

import ConfirmModal from "@/common/components/confirm-modal";
import EmptyState from "@/common/components/empty-state";
import Loadable from "@/common/components/loadable";
import type { IRowAction } from "@/common/components/row-actions";
import { useBoolean } from "@/common/hooks/use-boolean";
import { useListArticles } from "@/modules/contributions/hooks/use-list-articles";
import { type TSupplyEntry, useDeleteSupplyEntry } from "@/modules/supplies/hooks/use-delete-supply-entry";
import { useGetProjectSupplies } from "@/modules/supplies/hooks/use-get-project-supplies";
import { useSavePurchase } from "@/modules/supplies/hooks/use-save-purchase";
import { useListUsers } from "@/modules/users/hooks/use-list-users";

import PurchaseFormModal from "./purchase-form-modal";
import PurchasesList from "./purchases-list";
import SuppliesTable from "./supplies-table";
import SupplyFormModal from "./supply-form-modal";

const SKELETON_ROWS = 3;

interface ISuppliesSectionProps {
  projectId: string;
  isClosed: boolean;
  currentUserId: string;
  /** Las compras restan del balance: la página lo vuelve a pedir. */
  onChanged: () => void;
}

/**
 * Presupuesto del evento en una sola pestaña (Thony, 2026-12-09): arriba los totales y la lista por
 * artículo o servicio; abajo las compras del evento. Lo de cada actividad va en su resumen. Cada
 * bloque con su botón en secondary, sin primario que compita.
 */
export default function SuppliesSection({ projectId, isClosed, currentUserId, onChanged }: ISuppliesSectionProps) {
  const GetSupplies = useGetProjectSupplies();
  const ListArticles = useListArticles();
  const ListUsers = useListUsers();
  const DeleteEntry = useDeleteSupplyEntry();
  const SavePurchase = useSavePurchase();
  const showSupplyForm = useBoolean();
  const showPurchaseForm = useBoolean();
  const [supplyTarget, setSupplyTarget] = useState<ISupplyRow | undefined>();
  const [purchaseTarget, setPurchaseTarget] = useState<IPurchaseResource | undefined>();
  const [deleteTarget, setDeleteTarget] = useState<TSupplyEntry | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    GetSupplies.handler(projectId, controller.signal);
    ListArticles.handler(controller.signal);
    ListUsers.handler(controller.signal);
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  const supplies = GetSupplies.supplies;

  const openSupply = (row?: ISupplyRow) => {
    setSupplyTarget(row);
    showSupplyForm.on();
  };

  const openPurchase = (purchase?: IPurchaseResource) => {
    setPurchaseTarget(purchase);
    showPurchaseForm.on();
  };

  /* Un artículo que llegó sin estar en la lista se agrega con el lápiz; quitar solo si está en ella. */
  const buildSupplyActions = (row: ISupplyRow): IRowAction[] => [
    { icon: row.supplyId ? Pencil : Plus, label: row.supplyId ? "Editar" : "Agregar a la lista", inline: true, onClick: () => openSupply(row) },
    ...(row.supplyId
      ? [
          {
            icon: Trash2,
            label: "Quitar de la lista",
            variant: "destructive" as const,
            onClick: () => setDeleteTarget({ kind: "supply", id: row.supplyId ?? "", name: row.article.name }),
          },
        ]
      : []),
  ];

  const buildPurchaseActions = (purchase: IPurchaseResource): IRowAction[] => [
    { icon: Pencil, label: "Editar", inline: true, onClick: () => openPurchase(purchase) },
    {
      icon: Trash2,
      label: "Eliminar",
      variant: "destructive",
      onClick: () => setDeleteTarget({ kind: "purchase", id: purchase.id }),
    },
  ];

  const savePurchase = async (payload: IPurchaseInput) => {
    const saved = await SavePurchase.handler(projectId, payload, purchaseTarget?.id ?? null);
    if (!saved) {
      return false;
    }
    GetSupplies.onReplace(saved);
    onChanged();
    return true;
  };

  const confirmDelete = async () => {
    if (!deleteTarget) {
      return;
    }
    const result = await DeleteEntry.handler(deleteTarget);
    if (result) {
      GetSupplies.onReplace(result);
      if (deleteTarget.kind === "purchase") {
        onChanged();
      }
    }
    setDeleteTarget(null);
  };

  return (
    <section className="space-y-6">
      <Loadable isLoading={supplies === null} skeleton={<SuppliesSkeleton />} className="space-y-6">
        {supplies && (
          <>
            <div className="space-y-3">
              <BlockHeader title="Lo que se necesita">
                {!isClosed && (
                  <Button type="button" variant="secondary" onClick={() => openSupply()}>
                    <Plus />
                    Agregar
                  </Button>
                )}
              </BlockHeader>
              {supplies.rows.length === 0 ? (
                <EmptyState
                  icon={Package}
                  title="Todavía no hay nada en el presupuesto"
                  description="Anota lo que necesita el evento, también servicios. Lo donado y lo comprado se suman solos."
                />
              ) : (
                <>
                  <SupplyTotals totals={supplies.totals} />
                  <SuppliesTable rows={supplies.rows} buildActions={isClosed ? null : buildSupplyActions} />
                </>
              )}
            </div>

            <div className="space-y-3">
              <BlockHeader title="Compras del evento">
                {!isClosed && (
                  <Button type="button" variant="secondary" onClick={() => openPurchase()}>
                    <Plus />
                    Nueva compra
                  </Button>
                )}
              </BlockHeader>
              {supplies.purchases.length === 0 ? (
                <EmptyState icon={ReceiptText} title="Todavía no hay compras" />
              ) : (
                <PurchasesList purchases={supplies.purchases} buildActions={isClosed ? null : buildPurchaseActions} />
              )}
            </div>
          </>
        )}
      </Loadable>

      <SupplyFormModal
        open={showSupplyForm.active}
        projectId={projectId}
        row={supplyTarget}
        articles={ListArticles.articles}
        onArticleSaved={ListArticles.onUpsert}
        onSaved={GetSupplies.onReplace}
        onClose={showSupplyForm.off}
      />

      <PurchaseFormModal
        open={showPurchaseForm.active}
        purchase={purchaseTarget}
        users={ListUsers.users}
        articles={ListArticles.articles}
        currentUserId={currentUserId}
        onArticleSaved={ListArticles.onUpsert}
        onSubmit={savePurchase}
        onClose={showPurchaseForm.off}
      />

      <ConfirmModal
        open={deleteTarget !== null}
        title={deleteTarget?.kind === "purchase" ? "¿Eliminar compra?" : "¿Quitar de la lista?"}
        description={
          deleteTarget?.kind === "purchase"
            ? "Se eliminará la compra con todo lo que tiene, y su total vuelve al balance."
            : `«${deleteTarget?.name ?? ""}» sale de la lista. Lo donado y lo comprado se siguen contando.`
        }
        confirmLabel={deleteTarget?.kind === "purchase" ? "Eliminar" : "Quitar"}
        variant="destructive"
        loading={DeleteEntry.loading}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </section>
  );
}

/* Etiqueta y valor en línea, sin cajas: estimado, gastado y lo que falta gastar. */
function SupplyTotals({ totals }: { totals: ISupplyTotals }) {
  const entries = [
    { label: "Estimado", amount: totals.estimated },
    { label: "Gastado", amount: totals.spent },
    { label: "Por gastar", amount: totals.remaining },
  ];
  return (
    <dl className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
      {entries.map((entry) => (
        <div key={entry.label} className="flex items-baseline gap-1.5">
          <dt className="text-muted-foreground">{entry.label}:</dt>
          <dd className="font-medium whitespace-nowrap text-foreground tabular-nums">{formatSoles(entry.amount)}</dd>
        </div>
      ))}
    </dl>
  );
}

function BlockHeader({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="flex min-h-9 items-center justify-between gap-3">
      <h3 className="font-heading text-base font-medium text-foreground">{title}</h3>
      {children}
    </div>
  );
}

/* Con la forma de las dos tablas: encabezado celeste y filas. */
function SuppliesSkeleton() {
  return (
    <div className="space-y-6">
      {[0, 1].map((block) => (
        <div key={block} className="space-y-3">
          <Skeleton className="h-5 w-40 rounded-md" />
          <div className="overflow-hidden rounded-sm border border-border bg-card">
            <div className="h-10 border-b border-border bg-secondary" />
            {Array.from({ length: SKELETON_ROWS }, (_, index) => (
              <div key={index} className="flex items-center gap-4 border-b border-border px-3 py-3 last:border-b-0">
                <Skeleton className="h-4 w-40 rounded-md" />
                <Skeleton className="ml-auto h-4 w-16 rounded-md" />
                <Skeleton className="h-4 w-16 rounded-md" />
                <Skeleton className="h-4 w-16 rounded-md" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
