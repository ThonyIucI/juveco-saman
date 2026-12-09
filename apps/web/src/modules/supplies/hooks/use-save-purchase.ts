import type { IProjectSupplies, IPurchaseInput } from "@juveco/shared/supplies";
import { toast } from "sonner";

import { useRequest } from "@/common/hooks/use-request";
import { createPurchaseRequest, updatePurchaseRequest } from "@/modules/supplies/services/supply.service";

/** Registra una compra o, si viene `purchaseId`, la edita. */
export const useSavePurchase = () => {
  const { loading, handleRequest } = useRequest<IProjectSupplies>();

  const handler = (projectId: string, payload: IPurchaseInput, purchaseId: string | null) =>
    handleRequest(async () => {
      const saved = purchaseId
        ? await updatePurchaseRequest(purchaseId, payload)
        : await createPurchaseRequest(projectId, payload);
      toast.success(purchaseId ? "Compra actualizada" : "Compra registrada");
      return saved;
    });

  return { loading, handler };
};
