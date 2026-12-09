import { Button } from "@juveco/ui/components/button";
import type { IUserResource } from "@juveco/shared/users";
import { populatedCenterById } from "@juveco/shared/neighborhoods";
import { fullName } from "@juveco/shared/people";
import { EUserRole, isAdminRole } from "@juveco/shared/roles";
import { createFileRoute } from "@tanstack/react-router";
import { KeyRound, Pencil, Plus, Search, Trash2, Users } from "lucide-react";
import { type ChangeEvent, useEffect, useState } from "react";

import ConfirmModal from "@/common/components/confirm-modal";
import EmptyState from "@/common/components/empty-state";
import FilterButton from "@/common/components/filter-button";
import ListPagination, { ResultsCounter } from "@/common/components/list-pagination";
import Loadable from "@/common/components/loadable";
import PageBox from "@/common/components/page-box";
import PageContainer from "@/common/components/page-container";
import PageHeader from "@/common/components/page-header";
import type { IRowAction } from "@/common/components/row-actions";
import SearchInput from "@/common/components/search-input";
import StickyToolbar from "@/common/components/sticky-toolbar";
import { isInPopulatedCenter, useActivePopulatedCenter } from "@/common/hooks/use-active-populated-center";
import { useBoolean } from "@/common/hooks/use-boolean";
import { usePagination } from "@/common/hooks/use-pagination";
import AccessFormModal from "@/modules/users/components/access-form-modal";
import UserDetailPanel from "@/modules/users/components/user-detail-panel";
import { UserFilterFields, UserFiltersModal } from "@/modules/users/components/user-filters";
import UserFormModal from "@/modules/users/components/user-form-modal";
import UserMobileList from "@/modules/users/components/user-mobile-list";
import UserTable from "@/modules/users/components/user-table";
import { useDeleteUser } from "@/modules/users/hooks/use-delete-user";
import { useDocumentUserIds } from "@/modules/users/hooks/use-document-user-ids";
import { useListUsers } from "@/modules/users/hooks/use-list-users";
import {
  EMPTY_USER_FILTERS,
  type IUserFilters,
  countActiveUserFilters,
  matchesUserFilters,
} from "@/modules/users/utils/user-filters";
import { matchesUserSearch } from "@/modules/users/utils/user-search";

interface IUsersSearch {
  /** El usuario abierto en el detalle lateral: así se puede recargar o compartir el link. */
  usuario?: string;
}

export const Route = createFileRoute("/_app/usuarios")({
  validateSearch: (search: Record<string, unknown>): IUsersSearch => ({
    usuario: typeof search.usuario === "string" ? search.usuario : undefined,
  }),
  component: UsersPage,
});

const PAGE_SIZE_OPTIONS = [10, 20, 50];

/* Los que tienen rol van arriba para no buscarlos con scroll (Thony, 2026-11-09); luego por nombre. */
const ROLE_ORDER: Record<string, number> = {
  [EUserRole.SUPERADMIN]: 0,
  [EUserRole.ADMIN]: 1,
  [EUserRole.BRIGADIST]: 2,
};
const LAST_ROLE_RANK = 3;

const compareByRoleThenName = (first: IUserResource, second: IUserResource): number =>
  (ROLE_ORDER[first.role] ?? LAST_ROLE_RANK) - (ROLE_ORDER[second.role] ?? LAST_ROLE_RANK) ||
  fullName(first).localeCompare(fullName(second), "es");

const pluralize = (count: number, singular: string, plural: string) =>
  `${count} ${count === 1 ? singular : plural}`;

/**
 * Usuarios: todas las personas de Juveco. Administradores y brigadistas las registran y editan;
 * solo el superadmin da acceso a la app. A quien entra a la app no se le elimina desde acá.
 */
function UsersPage() {
  const { user: me } = Route.useRouteContext();
  const isSuperadmin = me.role === EUserRole.SUPERADMIN;
  const ListUsers = useListUsers();
  const DeleteUser = useDeleteUser();
  const showForm = useBoolean();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();

  const [editTarget, setEditTarget] = useState<IUserResource | undefined>();
  const [deleteTarget, setDeleteTarget] = useState<IUserResource | null>(null);
  const [accessTarget, setAccessTarget] = useState<IUserResource | null>(null);
  const [term, setTerm] = useState("");
  const [filters, setFilters] = useState<IUserFilters>(EMPTY_USER_FILTERS);
  const showFilters = useBoolean();

  useEffect(() => {
    const controller = new AbortController();
    ListUsers.handler(controller.signal);
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isLoading = ListUsers.loading && ListUsers.users.length === 0;
  /*
    Solo las personas del pueblo elegido en el menú (2026-11-30); las que no tienen barrio, solo en
    «Todos». Un barrio filtrado de otro pueblo no cuenta.
  */
  const populatedCenterId = useActivePopulatedCenter();
  const users = ListUsers.users.filter((user) => isInPopulatedCenter(user.neighborhood?.id ?? null, populatedCenterId));
  const effectiveFilters: IUserFilters = {
    ...filters,
    neighborhoodId: isInPopulatedCenter(filters.neighborhoodId || null, populatedCenterId) ? filters.neighborhoodId : "",
  };

  /* Se busca en la lista ya cargada (toda, aunque sea de otro pueblo): abrir un link con `?usuario=` no pide nada más. */
  const openUser = ListUsers.users.find((item) => item.id === search.usuario) ?? null;

  const normalizedTerm = term.trim().toLowerCase();
  /* La lista no trae el DNI: uno completo se busca en el servidor. */
  const documentUserIds = useDocumentUserIds(term);
  const visible = users
    .filter(
      (user) =>
        !normalizedTerm || documentUserIds.includes(user.id) || matchesUserSearch(user, normalizedTerm),
    )
    .filter((user) => matchesUserFilters(user, effectiveFilters))
    .sort(compareByRoleThenName);
  const activeFilterCount = countActiveUserFilters(effectiveFilters);
  const pager = usePagination(visible, { initialPageSize: PAGE_SIZE_OPTIONS[0] });
  const hasContent = !isLoading && visible.length > 0;

  const handleSearchChange = (event: ChangeEvent<HTMLInputElement>) => {
    setTerm(event.target.value);
    pager.resetPage();
  };

  /* Con otros filtros, la página actual puede no existir: se vuelve a la primera. */
  const handleFiltersChange = (next: IUserFilters) => {
    setFilters(next);
    pager.resetPage();
  };

  const openDetail = (user: IUserResource) => navigate({ search: { usuario: user.id } });
  const closeDetail = () => navigate({ search: {} });

  const openCreate = () => {
    setEditTarget(undefined);
    showForm.on();
  };

  const openEdit = (user: IUserResource) => {
    setEditTarget(user);
    showForm.on();
  };

  const confirmDelete = async () => {
    if (!deleteTarget) {
      return;
    }
    const deleted = await DeleteUser.handler(deleteTarget);
    if (deleted) {
      ListUsers.onRemove(deleted.id);
      if (search.usuario === deleted.id) {
        closeDetail();
      }
    }
    setDeleteTarget(null);
  };

  const buildActions = (user: IUserResource): IRowAction[] => {
    const isPlainUser = user.role === EUserRole.USER;
    /* Editar se usa mucho: va directo en tabla, card y detalle, no en `⋯` (Thony, 2026-11-09). */
    const edit: IRowAction = { icon: Pencil, label: "Editar", inline: true, onClick: () => openEdit(user) };
    const grantAccess: IRowAction = { icon: KeyRound, label: "Dar acceso", onClick: () => setAccessTarget(user) };
    const remove: IRowAction = {
      icon: Trash2,
      label: "Eliminar",
      variant: "destructive",
      onClick: () => setDeleteTarget(user),
    };
    if (!isPlainUser) {
      return [edit];
    }
    return isSuperadmin ? [edit, grantAccess, remove] : [edit, remove];
  };

  const searchInput = (
    <SearchInput
      placeholder="Buscar usuario…"
      aria-label="Buscar usuario por nombre, barrio, número, usuario, DNI o nota"
      value={term}
      onChange={handleSearchChange}
    />
  );

  const pagination = (
    <ListPagination
      currentPage={pager.currentPage}
      totalPages={pager.totalPages}
      onPageChange={pager.setPage}
      pageSize={pager.pageSize}
      pageSizeOptions={PAGE_SIZE_OPTIONS}
      onPageSizeChange={pager.changePageSize}
    />
  );

  return (
    <PageContainer>
      {/* Como cartillas (Thony, 2026-11-09): encabezado y cuerpo en cajas sobre el fondo gris. */}
      <PageBox>
        <PageHeader
          title="Usuarios"
          subtitle={users.length > 0 ? pluralize(users.length, "usuario", "usuarios") : undefined}
          isLoadingSubtitle={isLoading}
          action={
            /* `lg`: botón de acción de la página. */
            <Button type="button" size="lg" onClick={openCreate}>
              <Plus />
              Agregar
            </Button>
          }
        />
      </PageBox>

      <PageBox isFill>
        <Loadable
          isLoading={isLoading}
          className="space-y-4"
          skeleton={
            <div className="space-y-1.5">
              <ResultsCounter from={0} to={0} total={0} isLoading className="text-xs" />
              <UserTable users={[]} isLoading buildActions={buildActions} onOpen={openDetail} />
              <UserMobileList users={[]} isLoading buildActions={buildActions} onOpen={openDetail} />
            </div>
          }
        >
        {/* Escritorio: el buscador a la izquierda y los filtros a la derecha, alineados abajo. */}
        {users.length > 0 && (
          <div className="hidden items-end justify-between gap-4 md:flex">
            <div className="w-full max-w-sm">{searchInput}</div>
            <div className="w-full max-w-md">
              <UserFilterFields
                filters={effectiveFilters}
                populatedCenterId={populatedCenterId}
                onChange={handleFiltersChange}
                isRow
              />
            </div>
          </div>
        )}

        {/* Celular: el buscador en su barra fija y, a su derecha, el botón que abre los filtros. */}
        {users.length > 0 && (
          <StickyToolbar className="md:hidden">
            <div className="flex items-center gap-2">
              <div className="min-w-0 flex-1">{searchInput}</div>
              <FilterButton activeCount={activeFilterCount} onClick={showFilters.on} />
            </div>
          </StickyToolbar>
        )}

        {!isLoading && users.length === 0 && (
          <EmptyState
            icon={Users}
            title={
              populatedCenterId
                ? `Todavía no hay usuarios en ${populatedCenterById(populatedCenterId)?.name ?? ""}`
                : "Todavía no hay usuarios"
            }
            description="Registra a las personas de Juveco con su barrio y su WhatsApp."
            action={
              <Button type="button" variant="link" onClick={openCreate}>
                Agregar el primero
              </Button>
            }
          />
        )}

        {!isLoading && users.length > 0 && visible.length === 0 && (
          <EmptyState
            icon={Search}
            title={normalizedTerm ? `Sin resultados para "${term.trim()}"` : "Ninguno coincide con los filtros"}
            action={
              activeFilterCount > 0 && (
                <Button type="button" variant="link" onClick={() => handleFiltersChange(EMPTY_USER_FILTERS)}>
                  Quitar filtros
                </Button>
              )
            }
          />
        )}

        {hasContent && (
          /* El conteo pegado al listado. */
          <div className="space-y-1.5">
            <ResultsCounter
              from={pager.rangeStart}
              to={pager.rangeEnd}
              total={pager.totalItems}
              className="text-xs"
            />
            <UserTable
              users={pager.pagedItems}
              isLoading={false}
              buildActions={buildActions}
              onOpen={openDetail}
              footer={pagination}
            />
            <UserMobileList
              users={pager.pagedItems}
              isLoading={false}
              buildActions={buildActions}
              onOpen={openDetail}
            />
            <div className="rounded-xl bg-card px-4 py-3 shadow-card md:hidden">{pagination}</div>
          </div>
        )}
        </Loadable>
      </PageBox>

      <UserFiltersModal
        open={showFilters.active}
        filters={effectiveFilters}
        populatedCenterId={populatedCenterId}
        resultCount={visible.length}
        onChange={handleFiltersChange}
        onClose={showFilters.off}
      />

      {/* Editar desde acá actualiza la lista, y el panel lee de la lista: se refresca solo. */}
      <UserDetailPanel
        user={openUser}
        buildActions={buildActions}
        canManageOrganizations={isAdminRole(me.role)}
        onClose={closeDetail}
      />

      <UserFormModal
        open={showForm.active}
        user={editTarget}
        canGrantAccess={isSuperadmin}
        onSaved={ListUsers.onUpsert}
        onClose={showForm.off}
      />

      <AccessFormModal user={accessTarget} onSaved={ListUsers.onUpsert} onClose={() => setAccessTarget(null)} />

      <ConfirmModal
        open={deleteTarget !== null}
        title={`¿Eliminar a «${deleteTarget ? fullName(deleteTarget) : ""}»?`}
        description="Se borra de la lista de usuarios. Esto no se puede deshacer."
        confirmLabel="Eliminar"
        variant="destructive"
        loading={DeleteUser.loading}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </PageContainer>
  );
}
