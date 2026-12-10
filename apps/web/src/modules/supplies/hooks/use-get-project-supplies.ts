import type { IProjectSupplies } from "@juveco/shared/supplies";

import { useRequest } from "@/common/hooks/use-request";
import { getProjectSuppliesRequest } from "@/modules/supplies/services/supply.service";

/** La pestaña Presupuesto de un proyecto. `onReplace` la cambia por la que devuelve cada guardado. */
export const useGetProjectSupplies = () => {
  const request = useRequest<IProjectSupplies>();

  const handler = (projectId: string, signal?: AbortSignal) =>
    request.handleRequest(() => getProjectSuppliesRequest(projectId, signal));

  const onReplace = (supplies: IProjectSupplies) => request.setData(() => supplies);

  return { supplies: request.data, loading: request.loading, handler, onReplace };
};
