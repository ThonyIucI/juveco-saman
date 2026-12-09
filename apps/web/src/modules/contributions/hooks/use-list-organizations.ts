import type { IOrganizationResource } from "@juveco/shared/organizations";

import { useRequest } from "@/common/hooks/use-request";
import { listOrganizationsRequest } from "@/modules/contributions/services/contribution.service";

/** Todos los negocios, para el buscador de quién apoya. `onUpsert` agrega uno recién creado. */
export const useListOrganizations = () => {
  const request = useRequest<IOrganizationResource[]>();

  const handler = (signal?: AbortSignal) => request.handleRequest(() => listOrganizationsRequest(signal));

  const onUpsert = (saved: IOrganizationResource) =>
    request.setData((previous) => {
      const list = previous ?? [];
      const next = list.some((entry) => entry.id === saved.id)
        ? list.map((entry) => (entry.id === saved.id ? saved : entry))
        : [...list, saved];
      return [...next].sort((first, second) => first.name.localeCompare(second.name, "es"));
    });

  return { organizations: request.data ?? [], loading: request.loading, handler, onUpsert };
};
