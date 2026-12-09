import type { IArticleResource } from "@juveco/shared/articles";

import { useRequest } from "@/common/hooks/use-request";
import { listArticlesRequest } from "@/modules/contributions/services/contribution.service";

/** El catálogo de artículos. `onUpsert` agrega o reemplaza uno recién creado o corregido. */
export const useListArticles = () => {
  const request = useRequest<IArticleResource[]>();

  const handler = (signal?: AbortSignal) => request.handleRequest(() => listArticlesRequest(signal));

  const onUpsert = (saved: IArticleResource) =>
    request.setData((previous) => {
      const list = previous ?? [];
      const next = list.some((entry) => entry.id === saved.id)
        ? list.map((entry) => (entry.id === saved.id ? saved : entry))
        : [...list, saved];
      return [...next].sort((first, second) => first.name.localeCompare(second.name, "es"));
    });

  return { articles: request.data ?? [], loading: request.loading, handler, onUpsert };
};
