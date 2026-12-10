import type { IPurchaseInput, IPurchaseResource } from "@juveco/shared/supplies";
import { toast } from "sonner";

import { useRequest } from "@/common/hooks/use-request";
import {
  createActivityPurchaseRequest,
  updateActivityPurchaseRequest,
} from "@/modules/supplies/services/supply.service";

/** Registra una compra de la actividad o, si viene `purchaseId`, la edita. */
export const useSaveActivityPurchase = () => {
  const { loading, handleRequest } = useRequest<IPurchaseResource[]>();

  const handler = (activityId: string, payload: IPurchaseInput, purchaseId: string | null) =>
    handleRequest(async () => {
      const saved = purchaseId
        ? await updateActivityPurchaseRequest(activityId, purchaseId, payload)
        : await createActivityPurchaseRequest(activityId, payload);
      toast.success(purchaseId ? "Compra actualizada" : "Compra registrada");
      return saved;
    });

  return { loading, handler };
};
