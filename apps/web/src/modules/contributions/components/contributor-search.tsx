import { IconButton } from "@juveco/ui/components/icon-button";
import type { IOrganizationResource } from "@juveco/shared/organizations";
import { fullName } from "@juveco/shared/people";
import type { IUserResource } from "@juveco/shared/users";
import { Plus, Search, Store, UserRoundPlus, X } from "lucide-react";
import { type KeyboardEvent, useId, useState } from "react";

import InitialsAvatar, { avatarColorOf } from "@/common/components/initials-avatar";
import SearchInput from "@/common/components/search-input";
import type { IPersonInitialValues } from "@/common/utils/person-form";
import UserFormModal from "@/modules/users/components/user-form-modal";
import { matchesUserSearch, personValuesOfTyped } from "@/modules/users/utils/user-search";

import { organizationIconOf } from "./user-organizations-section";

/* Por grupo: si no está entre los primeros, se escribe más. */
const MAX_RESULTS_PER_KIND = 4;

/** Quien apoya: una persona, o un negocio con su encargada. */
export type TContributor =
  | { kind: "PERSON"; user: IUserResource }
  | { kind: "ORGANIZATION"; organization: IOrganizationResource; owner: IUserResource | null };

interface IContributorSearchProps {
  id?: string;
  users: IUserResource[];
  organizations: IOrganizationResource[];
  value: TContributor | null;
  isInvalid?: boolean;
  onChange: (contributor: TContributor | null) => void;
  onUserCreated: (user: IUserResource) => void;
  /** «Crear negocio «…»»: quien llama abre la modal del negocio con lo escrito. */
  onStartCreateOrganization: (name: string) => void;
  /** Tocar la card de un negocio elegido: quien llama abre su modal de edición. */
  onEditOrganization: (organization: IOrganizationResource) => void;
}

/* Lucide no trae «tienda con +»: la tienda con un + chico en la esquina, como `UserRoundPlus`. */
function StorePlusIcon() {
  return (
    <span aria-hidden className="relative size-5">
      <Store className="size-5" />
      <Plus strokeWidth={3} className="absolute -right-1 -bottom-1 size-3 rounded-full bg-background" />
    </span>
  );
}

const optionClassName =
  "flex w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-left transition-colors hover:bg-muted";
const createClassName =
  "flex w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 text-left font-medium text-primary transition-colors hover:bg-muted";

/**
 * Un solo buscador para quién apoya (Thony, 2026-12-09): personas y negocios juntos. El negocio
 * ya trae a su encargada, así que no se elige a las dos. Arriba van «Crear persona» y «Crear
 * negocio» con lo escrito. Filtra las listas ya cargadas, como `UserSearch`.
 */
export default function ContributorSearch({
  id,
  users,
  organizations,
  value,
  isInvalid,
  onChange,
  onUserCreated,
  onStartCreateOrganization,
  onEditOrganization,
}: IContributorSearchProps) {
  const listId = useId();
  const [term, setTerm] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  const [personValues, setPersonValues] = useState<IPersonInitialValues | null>(null);
  /* La persona elegida se edita tocando su card, como en `UserSearch`; el negocio, igual. */
  const [editTarget, setEditTarget] = useState<IUserResource | null>(null);

  if (value) {
    const isOrganization = value.kind === "ORGANIZATION";
    const title = isOrganization ? value.organization.name : fullName(value.user);
    const OrganizationIcon = isOrganization ? organizationIconOf(value.organization) : null;
    const openEdit = () => {
      if (value.kind === "PERSON") {
        setEditTarget(value.user);
      } else {
        onEditOrganization(value.organization);
      }
    };
    return (
      <>
        <div className="flex items-center gap-3 rounded-lg bg-primary/8 px-3 py-2 ring-1 ring-primary/20">
          {/* `div` con rol de botón: adentro van párrafos, que un `<button>` no admite. */}
          <div
            role="button"
            tabIndex={0}
            title={isOrganization ? "Editar negocio" : "Editar persona"}
            aria-label={`Editar a ${title}`}
            onClick={openEdit}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                openEdit();
              }
            }}
            className="-m-1 flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-md p-1 text-left outline-none hover:bg-primary/5 focus-visible:ring-4 focus-visible:ring-ring/30"
          >
            {OrganizationIcon ? (
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                <OrganizationIcon className="size-5" />
              </span>
            ) : (
              <InitialsAvatar name={title} color={avatarColorOf(title)} />
            )}
            <div className="min-w-0 flex-1">
              <p className="line-clamp-2 font-heading font-medium wrap-anywhere text-foreground">{title}</p>
              {isOrganization && value.owner && (
                <p className="text-sm text-muted-foreground">de {fullName(value.owner)}</p>
              )}
            </div>
          </div>
          <IconButton label="Cambiar quién apoya" onClick={() => onChange(null)}>
            <X />
          </IconButton>
        </div>

        {/* Al guardar, la lista se entera y la card muestra los datos nuevos. */}
        <UserFormModal
          open={editTarget !== null}
          user={editTarget ?? undefined}
          onSaved={(saved) => {
            onUserCreated(saved);
            onChange({ kind: "PERSON", user: saved });
          }}
          onClose={() => setEditTarget(null)}
        />
      </>
    );
  }

  const normalizedTerm = term.trim().toLowerCase();
  const ownerOf = (organization: IOrganizationResource) =>
    users.find((user) => user.id === organization.ownerUserId) ?? null;
  const people = normalizedTerm
    ? users.filter((user) => matchesUserSearch(user, normalizedTerm)).slice(0, MAX_RESULTS_PER_KIND)
    : [];
  /* Un negocio se encuentra por su nombre o por el de su encargada. */
  const businesses = normalizedTerm
    ? organizations
        .filter((organization) => {
          const owner = ownerOf(organization);
          return (
            organization.name.toLowerCase().includes(normalizedTerm) ||
            (owner !== null && fullName(owner).toLowerCase().includes(normalizedTerm))
          );
        })
        .slice(0, MAX_RESULTS_PER_KIND)
    : [];
  const isListShown = isOpen && normalizedTerm.length > 0;

  const close = () => {
    setTerm("");
    setIsOpen(false);
  };

  const choosePerson = (user: IUserResource) => {
    onChange({ kind: "PERSON", user });
    close();
  };

  const chooseOrganization = (organization: IOrganizationResource) => {
    onChange({ kind: "ORGANIZATION", organization, owner: ownerOf(organization) });
    close();
  };

  const startCreatePerson = () => {
    setPersonValues(personValuesOfTyped(term));
    setIsOpen(false);
  };

  const startCreateOrganization = () => {
    onStartCreateOrganization(term.trim());
    close();
  };

  /* Enter elige el primero: primero los negocios, que es lo que más se busca por nombre. */
  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") {
      setIsOpen(false);
      return;
    }
    if (event.key !== "Enter" || !normalizedTerm) {
      return;
    }
    event.preventDefault();
    const [firstBusiness] = businesses;
    const [firstPerson] = people;
    if (firstBusiness) {
      chooseOrganization(firstBusiness);
    } else if (firstPerson) {
      choosePerson(firstPerson);
    } else {
      startCreatePerson();
    }
  };

  return (
    <>
      <div className="relative">
        <SearchInput
          id={id}
          icon={Search}
          isCompact
          placeholder="Busca una persona o un negocio"
          aria-label="Buscar persona o negocio"
          aria-expanded={isListShown}
          aria-controls={listId}
          aria-invalid={isInvalid}
          autoComplete="off"
          value={term}
          onChange={(event) => {
            setTerm(event.target.value);
            setIsOpen(true);
          }}
          onFocus={() => setIsOpen(true)}
          /* Cerrar después del clic en un resultado, no antes. */
          onBlur={() => window.setTimeout(() => setIsOpen(false), 150)}
          onKeyDown={handleKeyDown}
        />

        {isListShown && (
          <ul
            id={listId}
            role="listbox"
            className="absolute inset-x-0 top-full z-20 mt-2 max-h-96 overflow-y-auto rounded-2xl bg-popover p-1.5 shadow-elevated"
          >
            <li role="option" aria-selected={false}>
              <button
                type="button"
                onMouseDown={(event) => event.preventDefault()}
                onClick={startCreatePerson}
                className={createClassName}
              >
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10">
                  <UserRoundPlus className="size-5" />
                </span>
                <span className="truncate">Crear persona «{term.trim()}»</span>
              </button>
            </li>
            <li role="option" aria-selected={false}>
              <button
                type="button"
                onMouseDown={(event) => event.preventDefault()}
                onClick={startCreateOrganization}
                className={createClassName}
              >
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10">
                  <StorePlusIcon />
                </span>
                <span className="truncate">Crear negocio «{term.trim()}»</span>
              </button>
            </li>

            {businesses.map((organization) => {
              const Icon = organizationIconOf(organization);
              const owner = ownerOf(organization);
              return (
                <li key={organization.id} role="option" aria-selected={false}>
                  <button
                    type="button"
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => chooseOrganization(organization)}
                    className={optionClassName}
                  >
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
                      <Icon className="size-5" />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate font-medium text-foreground">{organization.name}</span>
                      {owner && (
                        <span className="block truncate text-sm text-muted-foreground">de {fullName(owner)}</span>
                      )}
                    </span>
                  </button>
                </li>
              );
            })}

            {people.map((user) => (
              <li key={user.id} role="option" aria-selected={false}>
                <button
                  type="button"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => choosePerson(user)}
                  className={optionClassName}
                >
                  <InitialsAvatar name={fullName(user)} color={avatarColorOf(fullName(user))} />
                  <span className="min-w-0">
                    <span className="block truncate font-medium text-foreground">{fullName(user)}</span>
                    {user.phone && (
                      <span className="block truncate text-muted-foreground tabular-nums">
                        +{user.phone.countryPrefix} {user.phone.number}
                      </span>
                    )}
                  </span>
                </button>
              </li>
            ))}

            {businesses.length === 0 && people.length === 0 && (
              <li className="flex items-center gap-2 px-3 py-2.5 text-muted-foreground">
                <Store aria-hidden className="size-4" />
                Nadie con «{term.trim()}»
              </li>
            )}
          </ul>
        )}
      </div>

      <UserFormModal
        open={personValues !== null}
        initialValues={personValues ?? undefined}
        onSaved={(created) => {
          onUserCreated(created);
          choosePerson(created);
        }}
        onClose={() => setPersonValues(null)}
      />
    </>
  );
}
