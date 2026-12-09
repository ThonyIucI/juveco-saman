import { Button } from "@juveco/ui/components/button";
import { Skeleton } from "@juveco/ui/components/skeleton";
import type { IPurchaseResource, ISupplyRow } from "@juveco/shared/supplies";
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
import { useListUsers } from "@/modules/users/hooks/use-list-users";

import PurchaseFormModal from "./purchase-form-modal";
import PurchasesList from "./purchases-list";
import SuppliesTable from "./supplies-table";
import SupplyFormModal from "./supply-form-modal";

const SKELETON_ROWS = 3;

interface ISuppliesSectionProps {
  projectId: string;
  activities: { id: string; name: string }[];
  isClosed: boolean;
  currentUserId: string;
  /** Las compras restan del balance: la página lo vuelve a pedir. */
  onChanged: () => void;
}

/**
 * Insumos y materiales del proyecto en una sola pestaña (Thony, 2026-12-09): arriba la lista por
 * artículo y abajo las compras. Cada bloque con su botón en secondary, sin primario que compita.
 */
export default function SuppliesSection({
  projectId,
  activities,
  isClosed,
  currentUserId,
  onChanged,
}: ISuppliesSectionProps) {
  const GetSupplies = useGetProjectSupplies();
  const ListArticles = useListArticles();
  const ListUsers = useListUsers();
  const DeleteEntry = useDeleteSupplyEntry();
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

  const handlePurchaseSaved = (...args: Parameters<typeof GetSupplies.onReplace>) => {
    GetSupplies.onReplace(...args);
    onChanged();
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
                    Agregar insumo
                  </Button>
                )}
              </BlockHeader>
              {supplies.rows.length === 0 ? (
                <EmptyState
                  icon={Package}
                  title="Todavía no hay insumos"
                  description="Anota lo que se necesita. Lo donado y lo comprado se suman solos."
                />
              ) : (
                <SuppliesTable rows={supplies.rows} buildActions={isClosed ? null : buildSupplyActions} />
              )}
            </div>

            <div className="space-y-3">
              <BlockHeader title="Compras">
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
        projectId={projectId}
        activities={activities}
        purchase={purchaseTarget}
        users={ListUsers.users}
        articles={ListArticles.articles}
        currentUserId={currentUserId}
        onArticleSaved={ListArticles.onUpsert}
        onSaved={handlePurchaseSaved}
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
