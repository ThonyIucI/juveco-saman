import { Button } from "@juveco/ui/components/button";
import { Skeleton } from "@juveco/ui/components/skeleton";
import type { IPurchaseInput, IPurchaseResource } from "@juveco/shared/supplies";
import type { IUserResource } from "@juveco/shared/users";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";

import ConfirmModal from "@/common/components/confirm-modal";
import { DetailSection } from "@/common/components/detail-section";
import type { IRowAction } from "@/common/components/row-actions";
import { useBoolean } from "@/common/hooks/use-boolean";
import { useListArticles } from "@/modules/contributions/hooks/use-list-articles";
import { useDeleteActivityPurchase } from "@/modules/supplies/hooks/use-delete-activity-purchase";
import { useListActivityPurchases } from "@/modules/supplies/hooks/use-list-activity-purchases";
import { useSaveActivityPurchase } from "@/modules/supplies/hooks/use-save-activity-purchase";

import PurchaseFormModal from "./purchase-form-modal";
import PurchasesList from "./purchases-list";

const SKELETON_ROWS = 2;

interface IActivityPurchasesSectionProps {
  activityId: string;
  users: IUserResource[];
  currentUserId: string;
  /** Las compras restan del balance de la actividad: la página lo vuelve a pedir. */
  onChanged: () => void;
}

/**
 * Las compras de una actividad (Thony, 2026-12-09): las mismas boletas que en el presupuesto del
 * evento, pero anotadas acá. Restan del balance de la actividad y no entran en el presupuesto.
 */
export default function ActivityPurchasesSection({
  activityId,
  users,
  currentUserId,
  onChanged,
}: IActivityPurchasesSectionProps) {
  const ListPurchases = useListActivityPurchases();
  const ListArticles = useListArticles();
  const SavePurchase = useSaveActivityPurchase();
  const DeletePurchase = useDeleteActivityPurchase();
  const showForm = useBoolean();
  const [target, setTarget] = useState<IPurchaseResource | undefined>();
  const [deleteTarget, setDeleteTarget] = useState<IPurchaseResource | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    ListPurchases.handler(activityId, controller.signal);
    ListArticles.handler(controller.signal);
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activityId]);

  const openForm = (purchase?: IPurchaseResource) => {
    setTarget(purchase);
    showForm.on();
  };

  const savePurchase = async (payload: IPurchaseInput) => {
    const saved = await SavePurchase.handler(activityId, payload, target?.id ?? null);
    if (!saved) {
      return false;
    }
    ListPurchases.onReplace(saved);
    onChanged();
    return true;
  };

  const confirmDelete = async () => {
    if (!deleteTarget) {
      return;
    }
    const result = await DeletePurchase.handler(activityId, deleteTarget.id);
    if (result) {
      ListPurchases.onReplace(result);
      onChanged();
    }
    setDeleteTarget(null);
  };

  const buildActions = (purchase: IPurchaseResource): IRowAction[] => [
    { icon: Pencil, label: "Editar", inline: true, onClick: () => openForm(purchase) },
    { icon: Trash2, label: "Eliminar", variant: "destructive", onClick: () => setDeleteTarget(purchase) },
  ];

  const { purchases } = ListPurchases;

  return (
    <>
      <DetailSection
        title="Compras"
        isBordered
        action={
          <Button type="button" size="sm" variant="outline" onClick={() => openForm()}>
            <Plus />
            Agregar
          </Button>
        }
      >
        {ListPurchases.loading && purchases.length === 0 ? (
          <div className="space-y-2">
            {Array.from({ length: SKELETON_ROWS }, (_, index) => (
              <Skeleton key={index} className="h-11 w-full rounded-md" />
            ))}
          </div>
        ) : purchases.length === 0 ? (
          <p className="py-1 text-sm text-muted-foreground">Todavía no hay compras.</p>
        ) : (
          <PurchasesList purchases={purchases} buildActions={buildActions} />
        )}
      </DetailSection>

      <PurchaseFormModal
        open={showForm.active}
        purchase={target}
        users={users}
        articles={ListArticles.articles}
        currentUserId={currentUserId}
        onArticleSaved={ListArticles.onUpsert}
        onSubmit={savePurchase}
        onClose={showForm.off}
      />

      <ConfirmModal
        open={deleteTarget !== null}
        title="¿Eliminar compra?"
        description="Se eliminará la compra con todo lo que tiene, y su total vuelve al balance."
        confirmLabel="Eliminar"
        variant="destructive"
        loading={DeletePurchase.loading}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </>
  );
}
