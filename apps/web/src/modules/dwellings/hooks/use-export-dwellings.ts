import { toast } from "sonner";

import { useRequest } from "@/common/hooks/use-request";
import { exportDwellingsRequest } from "@/modules/dwellings/services/dwelling.service";
import { downloadCensusWorkbook } from "@/modules/dwellings/utils/census-workbook";

/** Descarga el padrón completo en Excel, aunque la lista tenga filtros puestos (slice 4). */
export const useExportDwellings = () => {
  const { loading, handleRequest } = useRequest<true>();

  const handler = () =>
    handleRequest(async () => {
      const dwellings = await exportDwellingsRequest();
      await downloadCensusWorkbook(dwellings);
      toast.success("Padrón descargado");
      return true as const;
    });

  return { loading, handler };
};
