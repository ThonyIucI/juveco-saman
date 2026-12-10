import type { IProjectSupplies } from "@juveco/shared/supplies";
import { toast } from "sonner";

import { useRequest } from "@/common/hooks/use-request";
import { deletePurchaseRequest, deleteSupplyRequest } from "@/modules/supplies/services/supply.service";

/** Lo que se puede eliminar en la pestaña Presupuesto: una fila de la lista o una compra del evento. */
export type TSupplyEntry = { kind: "supply"; id: string; name: string } | { kind: "purchase"; id: string };

export const useDeleteSupplyEntry = () => {
  const { loading, handleRequest } = useRequest<IProjectSupplies>();

  const handler = (entry: TSupplyEntry) =>
    handleRequest(async () => {
      if (entry.kind === "supply") {
        const result = await deleteSupplyRequest(entry.id);
        toast.success(`«${entry.name}» quitado de la lista`);
        return result;
      }
      const result = await deletePurchaseRequest(entry.id);
      toast.success("Compra eliminada");
      return result;
    });

  return { loading, handler };
};
