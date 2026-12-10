import type { IPurchaseResource } from "@juveco/shared/supplies";

import { useRequest } from "@/common/hooks/use-request";
import { listActivityPurchasesRequest } from "@/modules/supplies/services/supply.service";

/** Las compras de una actividad. `onReplace` las cambia por las que devuelve cada guardado. */
export const useListActivityPurchases = () => {
  const request = useRequest<IPurchaseResource[]>();

  const handler = (activityId: string, signal?: AbortSignal) =>
    request.handleRequest(() => listActivityPurchasesRequest(activityId, signal));

  const onReplace = (purchases: IPurchaseResource[]) => request.setData(() => purchases);

  return { purchases: request.data ?? [], loading: request.loading, handler, onReplace };
};
