import { Skeleton } from "@juveco/ui/components/skeleton";
import { IconButton } from "@juveco/ui/components/icon-button";
import {
  EOrganizationType,
  type IOrganizationResource,
  organizationTypeLabels,
} from "@juveco/shared/organizations";
import { Landmark, Pencil, Plus, Store, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";

import ConfirmModal from "@/common/components/confirm-modal";
import { DetailSection } from "@/common/components/detail-section";
import RowActions from "@/common/components/row-actions";
import { useBoolean } from "@/common/hooks/use-boolean";
import { useUserOrganizations } from "@/modules/contributions/hooks/use-user-organizations";

import OrganizationFormModal from "./organization-form-modal";

export const organizationIconOf = (organization: { type: IOrganizationResource["type"] }) =>
  organization.type === EOrganizationType.INSTITUTION ? Landmark : Store;

interface IUserOrganizationsSectionProps {
  userId: string;
  ownerName: string;
}

/**
 * Los negocios e instituciones a cargo de la persona (acordado 2026-12-09), en su ficha: como en
 * el POS se le agrega la empresa al cliente. Desde acá se agregan, editan y eliminan.
 */
export default function UserOrganizationsSection({ userId, ownerName }: IUserOrganizationsSectionProps) {
  const UserOrganizations = useUserOrganizations();
  const showForm = useBoolean();
  const [editTarget, setEditTarget] = useState<IOrganizationResource | undefined>();
  const [deleteTarget, setDeleteTarget] = useState<IOrganizationResource | null>(null);

  useEffect(() => {
    UserOrganizations.reset();
    const controller = new AbortController();
    UserOrganizations.handler(userId, controller.signal);
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  const openCreate = () => {
    setEditTarget(undefined);
    showForm.on();
  };

  const openEdit = (organization: IOrganizationResource) => {
    setEditTarget(organization);
    showForm.on();
  };

  const confirmDelete = async () => {
    if (!deleteTarget) {
      return;
    }
    await UserOrganizations.deleteHandler(deleteTarget);
    setDeleteTarget(null);
  };

  const organizations = UserOrganizations.organizations;

  return (
    <>
      <DetailSection
        title="Negocios"
        action={
          <IconButton label="Agregar negocio" size="sm" isBordered onClick={openCreate}>
            <Plus />
          </IconButton>
        }
      >
        {organizations === null ? (
          <Skeleton className="h-5 w-40 rounded-md" />
        ) : organizations.length === 0 ? (
          <p className="text-sm text-muted-foreground">No tiene negocios a su cargo.</p>
        ) : (
          <ul className="divide-y divide-border">
            {organizations.map((organization) => {
              const Icon = organizationIconOf(organization);
              return (
                <li key={organization.id} className="flex min-h-11 items-center gap-3 py-1.5">
                  <Icon aria-hidden className="size-4.5 shrink-0 text-muted-foreground" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-foreground">{organization.name}</p>
                    <p className="text-xs text-muted-foreground">{organizationTypeLabels[organization.type]}</p>
                  </div>
                  <RowActions
                    isBordered
                    actions={[
                      { icon: Pencil, label: "Editar", inline: true, onClick: () => openEdit(organization) },
                      {
                        icon: Trash2,
                        label: "Eliminar",
                        inline: true,
                        variant: "destructive",
                        onClick: () => setDeleteTarget(organization),
                      },
                    ]}
                  />
                </li>
              );
            })}
          </ul>
        )}
      </DetailSection>

      <OrganizationFormModal
        open={showForm.active}
        ownerName={ownerName}
        organization={editTarget}
        onSubmit={(payload) => UserOrganizations.saveHandler(userId, payload, editTarget)}
        onClose={showForm.off}
      />

      <ConfirmModal
        open={deleteTarget !== null}
        title="¿Eliminar negocio?"
        description={deleteTarget ? `Se quitará «${deleteTarget.name}» de la ficha.` : ""}
        confirmLabel="Eliminar"
        variant="destructive"
        loading={UserOrganizations.isDeleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </>
  );
}
