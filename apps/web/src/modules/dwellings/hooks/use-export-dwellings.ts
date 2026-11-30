import type { TPopulatedCenterId } from "@juveco/shared/neighborhoods";
import { toast } from "sonner";

import { useRequest } from "@/common/hooks/use-request";
import { exportDwellingsRequest } from "@/modules/dwellings/services/dwelling.service";
import { downloadCensusWorkbook } from "@/modules/dwellings/utils/census-workbook";

/**
 * Descarga el padrón del pueblo elegido en el menú (`null`: todos), aunque la lista tenga filtros
 * puestos (slice 4). El servidor manda todo y el libro se queda con las hojas de ese pueblo.
 */
export const useExportDwellings = () => {
  const { loading, handleRequest } = useRequest<true>();

  const handler = (populatedCenterId: TPopulatedCenterId | null) =>
    handleRequest(async () => {
      const dwellings = await exportDwellingsRequest();
      await downloadCensusWorkbook(dwellings, populatedCenterId);
      toast.success("Padrón descargado");
      return true as const;
    });

  return { loading, handler };
};
