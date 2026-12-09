import type { IProjectSupplies, ISupplyInput } from "@juveco/shared/supplies";
import { toast } from "sonner";

import { useRequest } from "@/common/hooks/use-request";
import { createSupplyRequest, updateSupplyRequest } from "@/modules/supplies/services/supply.service";

/** Agrega un insumo a la lista o, si viene `supplyId`, lo edita. */
export const useSaveSupply = () => {
  const { loading, handleRequest } = useRequest<IProjectSupplies>();

  const handler = (projectId: string, payload: ISupplyInput, supplyId: string | null) =>
    handleRequest(async () => {
      const saved = supplyId
        ? await updateSupplyRequest(supplyId, payload)
        : await createSupplyRequest(projectId, payload);
      toast.success(supplyId ? "Insumo actualizado" : "Insumo agregado");
      return saved;
    });

  return { loading, handler };
};
