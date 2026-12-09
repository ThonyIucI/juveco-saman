import type { IOrganizationInput, IOrganizationResource } from "@juveco/shared/organizations";
import { toast } from "sonner";

import { useRequest } from "@/common/hooks/use-request";
import {
  createOrganizationRequest,
  deleteOrganizationRequest,
  listUserOrganizationsRequest,
  updateOrganizationRequest,
} from "@/modules/contributions/services/contribution.service";

const byName = (first: IOrganizationResource, second: IOrganizationResource) =>
  first.name.localeCompare(second.name, "es");

/** Los negocios de una persona: listar, crear, editar y eliminar, con la lista al día. */
export const useUserOrganizations = () => {
  const list = useRequest<IOrganizationResource[]>();
  const save = useRequest<IOrganizationResource>();
  const remove = useRequest<{ id: string }>();

  const handler = (userId: string, signal?: AbortSignal) =>
    list.handleRequest(() => listUserOrganizationsRequest(userId, signal));

  const onUpsert = (saved: IOrganizationResource) =>
    list.setData((previous) => {
      const current = previous ?? [];
      const next = current.some((entry) => entry.id === saved.id)
        ? current.map((entry) => (entry.id === saved.id ? saved : entry))
        : [...current, saved];
      return [...next].sort(byName);
    });

  /** Crea uno para `userId` o, si viene `organization`, lo edita. */
  const saveHandler = (userId: string, payload: IOrganizationInput, organization?: IOrganizationResource) =>
    save.handleRequest(async () => {
      const saved = organization
        ? await updateOrganizationRequest(organization.id, payload)
        : await createOrganizationRequest(userId, payload);
      toast.success(`«${saved.name}» ${organization ? "actualizado" : "agregado"}`);
      onUpsert(saved);
      return saved;
    });

  const deleteHandler = (organization: IOrganizationResource) =>
    remove.handleRequest(async () => {
      const deleted = await deleteOrganizationRequest(organization.id);
      toast.success(`«${organization.name}» eliminado`);
      list.setData((previous) => (previous ?? []).filter((entry) => entry.id !== organization.id));
      return deleted;
    });

  /* Al cambiar de persona, la lista anterior no se muestra mientras llega la nueva. */
  const reset = () => list.setData(() => null);

  return {
    organizations: list.data,
    loading: list.loading,
    isSaving: save.loading,
    isDeleting: remove.loading,
    handler,
    saveHandler,
    deleteHandler,
    reset,
  };
};
