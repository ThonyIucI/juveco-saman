import type { IContributionResource } from "@juveco/shared/contributions";

import { useRequest } from "@/common/hooks/use-request";
import { listContributionsRequest } from "@/modules/contributions/services/contribution.service";

/**
 * Los aportes del proyecto en general o, con `activityId`, los de esa actividad. `onUpsert` y
 * `onRemove` la mantienen al día.
 */
export const useListContributions = () => {
  const request = useRequest<IContributionResource[]>();

  const handler = (projectId: string, activityId: string | null, signal?: AbortSignal) =>
    request.handleRequest(() => listContributionsRequest(projectId, activityId, signal));

  const onUpsert = (saved: IContributionResource) =>
    request.setData((previous) => {
      const list = previous ?? [];
      return list.some((entry) => entry.id === saved.id)
        ? list.map((entry) => (entry.id === saved.id ? saved : entry))
        : [...list, saved];
    });

  const onRemove = (id: string) => request.setData((previous) => (previous ?? []).filter((entry) => entry.id !== id));

  return { contributions: request.data, loading: request.loading, handler, onUpsert, onRemove };
};
