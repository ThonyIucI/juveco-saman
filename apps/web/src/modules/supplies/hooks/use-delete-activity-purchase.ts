import type { IPurchaseResource } from "@juveco/shared/supplies";
import { toast } from "sonner";

import { useRequest } from "@/common/hooks/use-request";
import { deleteActivityPurchaseRequest } from "@/modules/supplies/services/supply.service";

export const useDeleteActivityPurchase = () => {
  const { loading, handleRequest } = useRequest<IPurchaseResource[]>();

  const handler = (activityId: string, purchaseId: string) =>
    handleRequest(async () => {
      const result = await deleteActivityPurchaseRequest(activityId, purchaseId);
      toast.success("Compra eliminada");
      return result;
    });

  return { loading, handler };
};
