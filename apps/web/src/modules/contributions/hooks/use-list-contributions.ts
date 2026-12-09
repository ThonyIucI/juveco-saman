import type { IContributionResource } from "@juveco/shared/contributions";

import { useRequest } from "@/common/hooks/use-request";
import { listContributionsRequest } from "@/modules/contributions/services/contribution.service";

/** Los aportes de un proyecto. `onUpsert` y `onRemove` la mantienen al día. */
export const useListContributions = () => {
  const request = useRequest<IContributionResource[]>();

  const handler = (projectId: string, signal?: AbortSignal) =>
    request.handleRequest(() => listContributionsRequest(projectId, signal));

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
