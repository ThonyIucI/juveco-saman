import { Button } from "@juveco/ui/components/button";
import { iconButtonVariants } from "@juveco/ui/components/icon-button";
import { ECensusSubmissionStatus } from "@juveco/shared/census-submissions";
import type { IDwellingDetailResource, IDwellingResource } from "@juveco/shared/dwellings";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { House, Inbox, Pencil, Plus, Search, Trash2 } from "lucide-react";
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
import { useBoolean } from "@/common/hooks/use-boolean";
import { usePagination } from "@/common/hooks/use-pagination";
import { useSessionState } from "@/common/hooks/use-session-state";
import DwellingCardList from "@/modules/dwellings/components/dwelling-card-list";
import {
  DwellingFilterFields,
  DwellingFiltersModal,
  DwellingStatusFilter,
} from "@/modules/dwellings/components/dwelling-filters";
import DwellingFormModal from "@/modules/dwellings/components/dwelling-form-modal";
import DwellingTable from "@/modules/dwellings/components/dwelling-table";
import { useListCensusSubmissions } from "@/modules/census/hooks/use-census-submissions";
import { useDeleteDwelling } from "@/modules/dwellings/hooks/use-delete-dwelling";
import { useListDwellings } from "@/modules/dwellings/hooks/use-list-dwellings";
import {
  EMPTY_DWELLING_FILTERS,
  type IDwellingFilters,
  countActiveDwellingFilters,
  matchesDwellingFilters,
} from "@/modules/dwellings/utils/dwelling-filters";

export const Route = createFileRoute("/_app/viviendas/")({
  component: DwellingsPage,
});

const PAGE_SIZE_OPTIONS = [10, 20, 50];
const FILTERS_STORAGE_KEY = "juveco:dwelling-filters";

const pluralize = (count: number, singular: string, plural: string) =>
  `${count} ${count === 1 ? singular : plural}`;

/**
 * Viviendas del empadronamiento: lista simple. «Nueva vivienda» abre el formulario y, al
 * guardar, lleva al detalle para cargar las familias enseguida. Tocar una fila abre el detalle.
 */
function DwellingsPage() {
  const navigate = useNavigate();
  const ListDwellings = useListDwellings();
  const DeleteDwelling = useDeleteDwelling();
  const ListSubmissions = useListCensusSubmissions();
  const showForm = useBoolean();
  const [editTarget, setEditTarget] = useState<IDwellingResource | undefined>();
  const [deleteTarget, setDeleteTarget] = useState<IDwellingResource | null>(null);
  /* Siguen puestos al volver a la lista, hasta cerrar la pestaña (Thony, 2026-11-29). */
  const [filters, setFilters] = useSessionState<IDwellingFilters>(FILTERS_STORAGE_KEY, EMPTY_DWELLING_FILTERS);
  const showFilters = useBoolean();

  useEffect(() => {
    const controller = new AbortController();
    ListDwellings.handler(controller.signal);
    ListSubmissions.handler(controller.signal);
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pendingCount = (ListSubmissions.submissions ?? []).filter(
    (submission) => submission.status === ECensusSubmissionStatus.PENDING,
  ).length;

  const { dwellings } = ListDwellings;
  const isLoading = ListDwellings.loading && dwellings.length === 0;
  const visible = dwellings.filter((dwelling) => matchesDwellingFilters(dwelling, filters));
  const activeFilterCount = countActiveDwellingFilters(filters);
  const pager = usePagination(visible, { initialPageSize: PAGE_SIZE_OPTIONS[0] });
  const hasContent = !isLoading && visible.length > 0;

  /* Con otros filtros, la página actual puede no existir: se vuelve a la primera. */
  const handleFiltersChange = (next: IDwellingFilters) => {
    setFilters(next);
    pager.resetPage();
  };

  const handleSearchChange = (event: ChangeEvent<HTMLInputElement>) =>
    handleFiltersChange({ ...filters, term: event.target.value });

  const clearFilters = () => handleFiltersChange(EMPTY_DWELLING_FILTERS);

  const searchInput = (
    <SearchInput
      placeholder="Buscar vivienda…"
      aria-label="Buscar vivienda por código, medidor o nombre de un integrante"
      value={filters.term}
      onChange={handleSearchChange}
    />
  );

  const openDetail = (dwelling: IDwellingResource) =>
    navigate({ to: "/viviendas/$dwellingId", params: { dwellingId: dwelling.id } });

  const openCreate = () => {
    setEditTarget(undefined);
    showForm.on();
  };

  const openEdit = (dwelling: IDwellingResource) => {
    setEditTarget(dwelling);
    showForm.on();
  };

  /* Nueva: al detalle, a cargar sus familias. Editada: la lista se actualiza. */
  const handleSaved = (saved: IDwellingDetailResource) => {
    if (editTarget) {
      ListDwellings.onUpsert(saved);
      return;
    }
    navigate({ to: "/viviendas/$dwellingId", params: { dwellingId: saved.id } });
  };

  const confirmDelete = async () => {
    if (!deleteTarget) {
      return;
    }
    const deleted = await DeleteDwelling.handler(deleteTarget);
    if (deleted) {
      ListDwellings.onRemove(deleted.id);
    }
    setDeleteTarget(null);
  };

  const buildActions = (dwelling: IDwellingResource): IRowAction[] => [
    { icon: Pencil, label: "Editar", inline: true, onClick: () => openEdit(dwelling) },
    { icon: Trash2, label: "Eliminar", variant: "destructive", onClick: () => setDeleteTarget(dwelling) },
  ];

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
      <PageBox>
        <PageHeader
          title="Viviendas"
          subtitle={dwellings.length > 0 ? pluralize(dwellings.length, "vivienda", "viviendas") : undefined}
          isLoadingSubtitle={isLoading}
          action={
            <div className="flex items-center gap-2">
              {/* Las solicitudes del formulario público, con cuántas faltan revisar. */}
              <Link
                to="/viviendas/solicitudes"
                title="Solicitudes del censo"
                aria-label={`Solicitudes del censo${pendingCount > 0 ? `: ${pendingCount} por revisar` : ""}`}
                className={iconButtonVariants({ size: "lg", isBordered: true })}
              >
                <Inbox />
                {pendingCount > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-xs leading-none font-semibold text-primary-foreground tabular-nums">
                    {pendingCount}
                  </span>
                )}
              </Link>
              <Button type="button" size="lg" onClick={openCreate}>
                <Plus />
                Nueva vivienda
              </Button>
            </div>
          }
        />
      </PageBox>

      {pendingCount > 0 && (
        <Link
          to="/viviendas/solicitudes"
          className="flex items-center gap-3 rounded-xl border border-yellow/50 bg-yellow/10 px-4 py-3 text-sm text-foreground transition-colors hover:bg-yellow/20"
        >
          <Inbox aria-hidden className="size-5 shrink-0" />
          <span className="flex-1">
            {pendingCount === 1
              ? "Llegó 1 solicitud del formulario público por revisar."
              : `Llegaron ${pendingCount} solicitudes del formulario público por revisar.`}
          </span>
          <span className="font-semibold text-primary dark:text-blue-400">Revisar</span>
        </Link>
      )}

      <PageBox isFill>
        <Loadable
          isLoading={isLoading}
          className="space-y-4"
          skeleton={
            <div className="space-y-1.5">
              <ResultsCounter from={0} to={0} total={0} isLoading className="text-xs" />
              <DwellingTable dwellings={[]} isLoading buildActions={buildActions} onOpen={openDetail} />
              <DwellingCardList dwellings={[]} isLoading buildActions={buildActions} onOpen={openDetail} />
            </div>
          }
        >
          {/* Escritorio: el buscador y el estado en badges arriba (con «Quitar filtros»), y los demás filtros en una fila. */}
          {dwellings.length > 0 && (
            <div className="hidden space-y-3 md:block">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <div className="w-full max-w-sm">{searchInput}</div>
                <DwellingStatusFilter filters={filters} onChange={handleFiltersChange} />
                {(activeFilterCount > 0 || filters.term) && (
                  <Button type="button" variant="link" className="ml-auto" onClick={clearFilters}>
                    Quitar filtros
                  </Button>
                )}
              </div>
              <DwellingFilterFields filters={filters} onChange={handleFiltersChange} isRow />
            </div>
          )}

          {/* Celular: el buscador en su barra fija y, a su derecha, el botón que abre los filtros. */}
          {dwellings.length > 0 && (
            <StickyToolbar className="md:hidden">
              <div className="flex items-center gap-2">
                <div className="min-w-0 flex-1">{searchInput}</div>
                <FilterButton activeCount={activeFilterCount} onClick={showFilters.on} />
              </div>
            </StickyToolbar>
          )}

          {!isLoading && dwellings.length > 0 && visible.length === 0 && (
            <EmptyState
              icon={Search}
              title={filters.term.trim() ? `Sin resultados para "${filters.term.trim()}"` : "Ninguna coincide con los filtros"}
              action={
                <Button type="button" variant="link" onClick={clearFilters}>
                  Quitar filtros
                </Button>
              }
            />
          )}

          {!isLoading && dwellings.length === 0 && (
            <EmptyState
              icon={House}
              title="Todavía no hay viviendas"
              description="Registra cada vivienda donde viva alguien, con sus familias y personas."
              action={
                <Button type="button" variant="link" onClick={openCreate}>
                  Registrar la primera
                </Button>
              }
            />
          )}

          {hasContent && (
            <div className="space-y-1.5">
              <ResultsCounter
                from={pager.rangeStart}
                to={pager.rangeEnd}
                total={pager.totalItems}
                className="text-xs"
              />
              <DwellingTable
                dwellings={pager.pagedItems}
                isLoading={false}
                buildActions={buildActions}
                onOpen={openDetail}
                footer={pagination}
              />
              <DwellingCardList
                dwellings={pager.pagedItems}
                isLoading={false}
                buildActions={buildActions}
                onOpen={openDetail}
              />
              <div className="rounded-xl bg-card px-4 py-3 shadow-card md:hidden">{pagination}</div>
            </div>
          )}
        </Loadable>
      </PageBox>

      <DwellingFiltersModal
        open={showFilters.active}
        filters={filters}
        resultCount={visible.length}
        onChange={handleFiltersChange}
        onClose={showFilters.off}
      />

      <DwellingFormModal
        open={showForm.active}
        dwelling={editTarget}
        onSaved={handleSaved}
        onClose={showForm.off}
      />

      <ConfirmModal
        open={deleteTarget !== null}
        title={`¿Eliminar la vivienda ${deleteTarget?.code ?? ""}?`}
        description="Solo se puede si no tiene familias. Esto no se puede deshacer."
        confirmLabel="Eliminar"
        variant="destructive"
        loading={DeleteDwelling.loading}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </PageContainer>
  );
}
