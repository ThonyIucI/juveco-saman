import type { IActivityDeliveryResource } from "@juveco/shared/activity-deliveries";

import { useRequest } from "@/common/hooks/use-request";
import { listActivityDeliveriesRequest } from "@/modules/activities/services/activity-finance.service";

/** Las entregas del equipo de una actividad. `onUpsert` y `onRemove` la mantienen al día. */
export const useListActivityDeliveries = () => {
  const request = useRequest<IActivityDeliveryResource[]>();

  const handler = (activityId: string, signal?: AbortSignal) =>
    request.handleRequest(() => listActivityDeliveriesRequest(activityId, signal));

  const onUpsert = (saved: IActivityDeliveryResource) =>
    request.setData((previous) => {
      const list = previous ?? [];
      return list.some((entry) => entry.id === saved.id)
        ? list.map((entry) => (entry.id === saved.id ? saved : entry))
        : [...list, saved];
    });

  const onRemove = (id: string) =>
    request.setData((previous) => (previous ?? []).filter((entry) => entry.id !== id));

  return { deliveries: request.data ?? [], loading: request.loading, handler, onUpsert, onRemove };
};
