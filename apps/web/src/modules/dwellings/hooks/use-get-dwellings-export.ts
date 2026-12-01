import type { IDwellingDetailResource } from "@juveco/shared/dwellings";

import { useRequest } from "@/common/hooks/use-request";
import { exportDwellingsRequest } from "@/modules/dwellings/services/dwelling.service";

/** Todo el padrón con familias e integrantes (lo mismo que el Excel), para las fichas. */
export const useGetDwellingsExport = () => {
  const request = useRequest<IDwellingDetailResource[]>();

  const handler = () => request.handleRequest(() => exportDwellingsRequest());

  return { dwellings: request.data, loading: request.loading, handler };
};
