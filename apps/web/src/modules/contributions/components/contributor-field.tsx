import type { IOrganizationResource } from "@juveco/shared/organizations";
import { fullName } from "@juveco/shared/people";
import type { IUserResource } from "@juveco/shared/users";
import { useState } from "react";

import { useUserOrganizations } from "@/modules/contributions/hooks/use-user-organizations";

import ContributorSearch, { type TContributor } from "./contributor-search";
import OrganizationFormModal from "./organization-form-modal";

/** Lo elegido: la persona o el negocio (con negocio, `userId` va vacío: la persona sale de él). */
export interface IContributorChoice {
  userId: string;
  organizationId: string;
}

/* Lo elegido, armado desde las listas cargadas. */
const contributorOf = (
  users: IUserResource[],
  organizations: IOrganizationResource[],
  { userId, organizationId }: IContributorChoice,
): TContributor | null => {
  const organization = organizationId ? organizations.find((entry) => entry.id === organizationId) : undefined;
  if (organization) {
    const owner = users.find((user) => user.id === organization.ownerUserId) ?? null;
    return { kind: "ORGANIZATION", organization, owner };
  }
  const user = userId ? users.find((entry) => entry.id === userId) : undefined;
  return user ? { kind: "PERSON", user } : null;
};

interface IContributorFieldProps {
  id?: string;
  users: IUserResource[];
  /** Todos los negocios, para buscarlos junto con las personas. */
  organizations: IOrganizationResource[];
  value: IContributorChoice;
  isInvalid?: boolean;
  onChange: (choice: IContributorChoice) => void;
  onUserCreated: (user: IUserResource) => void;
  onOrganizationSaved: (organization: IOrganizationResource) => void;
}

/**
 * Quién apoya o quién donó (Thony, 2026-12-09 y 2026-12-14): una persona o un negocio en un solo
 * buscador, con las modales para crear el negocio y corregirlo. Lo usan Aportes y Premios.
 */
export default function ContributorField({
  id,
  users,
  organizations,
  value,
  isInvalid,
  onChange,
  onUserCreated,
  onOrganizationSaved,
}: IContributorFieldProps) {
  const SaveOrganization = useUserOrganizations();
  const [organizationDraft, setOrganizationDraft] = useState<string | null>(null);
  /* El negocio elegido, abierto para corregirle el nombre u otro dato. */
  const [organizationEdit, setOrganizationEdit] = useState<IOrganizationResource | null>(null);
  const contributor = contributorOf(users, organizations, value);

  const choose = (chosen: TContributor | null) =>
    onChange({
      userId: chosen?.kind === "PERSON" ? chosen.user.id : "",
      organizationId: chosen?.kind === "ORGANIZATION" ? chosen.organization.id : "",
    });

  return (
    <>
      <ContributorSearch
        id={id}
        users={users}
        organizations={organizations}
        value={contributor}
        isInvalid={isInvalid}
        onChange={choose}
        onUserCreated={onUserCreated}
        onStartCreateOrganization={setOrganizationDraft}
        onEditOrganization={setOrganizationEdit}
      />

      <OrganizationFormModal
        open={organizationDraft !== null}
        ownerChoice={{ users, onUserCreated }}
        initialName={organizationDraft ?? ""}
        onSubmit={(payload, ownerUserId) => SaveOrganization.saveHandler(ownerUserId, payload)}
        onSaved={(organization) => {
          onOrganizationSaved(organization);
          onChange({ userId: "", organizationId: organization.id });
        }}
        onClose={() => setOrganizationDraft(null)}
      />

      {/* Al guardar, la lista de negocios se entera y la card muestra el nombre nuevo. */}
      <OrganizationFormModal
        open={organizationEdit !== null}
        organization={organizationEdit ?? undefined}
        ownerName={contributor?.kind === "ORGANIZATION" && contributor.owner ? fullName(contributor.owner) : undefined}
        onSubmit={(payload) =>
          organizationEdit
            ? SaveOrganization.saveHandler(organizationEdit.ownerUserId, payload, organizationEdit)
            : Promise.resolve(null)
        }
        onSaved={onOrganizationSaved}
        onClose={() => setOrganizationEdit(null)}
      />
    </>
  );
}
