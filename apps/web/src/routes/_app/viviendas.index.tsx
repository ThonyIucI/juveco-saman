import { Button } from "@juveco/ui/components/button";
import { IconButton, iconButtonVariants } from "@juveco/ui/components/icon-button";
import { Skeleton } from "@juveco/ui/components/skeleton";
import { cn } from "@juveco/ui/lib/utils";
import {
  ECensusEventType,
  EFollowUpStatus,
  type TFollowUpEventType,
  followUpStatusOf,
} from "@juveco/shared/census-events";
import { ECensusSubmissionStatus } from "@juveco/shared/census-submissions";
import type { IDwellingDetailResource, IDwellingResource } from "@juveco/shared/dwellings";
import { populatedCenterById } from "@juveco/shared/neighborhoods";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import {
  CircleCheck,
  House,
  Inbox,
  List,
  Map as MapIcon,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Send,
  Trash2,
} from "lucide-react";
import { type ChangeEvent, useEffect, useState } from "react";

import ConfirmModal from "@/common/components/confirm-modal";
import EmptyState from "@/common/components/empty-state";
import FilterButton from "@/common/components/filter-button";
import FloatingActionButton from "@/common/components/floating-action-button";
import DownloadIcon from "@/common/components/icons/download-icon";
import ListPagination, { ResultsCounter } from "@/common/components/list-pagination";
import Loadable from "@/common/components/loadable";
import PageBox from "@/common/components/page-box";
import PageContainer from "@/common/components/page-container";
import PageHeader from "@/common/components/page-header";
import type { IRowAction } from "@/common/components/row-actions";
import SearchInput from "@/common/components/search-input";
import SegmentedTabs, { type ISegmentedTabOption } from "@/common/components/segmented-tabs";
import StickyToolbar from "@/common/components/sticky-toolbar";
import { isInPopulatedCenter, useActivePopulatedCenter } from "@/common/hooks/use-active-populated-center";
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
import DwellingMapView, { DWELLING_MAP_HEIGHT_CLASS } from "@/modules/dwellings/components/dwelling-map-view";
import DwellingTable from "@/modules/dwellings/components/dwelling-table";
import { useListCensusSubmissions } from "@/modules/census/hooks/use-census-submissions";
import { useDeleteDwelling } from "@/modules/dwellings/hooks/use-delete-dwelling";
import { useListDwellings } from "@/modules/dwellings/hooks/use-list-dwellings";
import { useMarkFollowUp } from "@/modules/dwellings/hooks/use-mark-follow-up";
import { loadCensusEvent } from "@/modules/dwellings/utils/census-event";
import { toDwellingFilterSearch } from "@/modules/dwellings/utils/dwelling-filter-search";
import {
  EMPTY_DWELLING_FILTERS,
  EMissingData,
  type IDwellingFilters,
  countActiveDwellingFilters,
  matchesDwellingFilters,
} from "@/modules/dwellings/utils/dwelling-filters";

export const Route = createFileRoute("/_app/viviendas/")({
  component: DwellingsPage,
});

const PAGE_SIZE_OPTIONS = [10, 20, 50];
const FILTERS_STORAGE_KEY = "juveco:dwelling-filters";
const VIEW_STORAGE_KEY = "juveco:dwelling-view";

type TDwellingView = "list" | "map";

const VIEW_OPTIONS: ISegmentedTabOption<TDwellingView>[] = [
  { value: "list", icon: List, label: "Listado" },
  { value: "map", icon: MapIcon, label: "Mapa" },
];

const pluralize = (count: number, singular: string, plural: string) =>
  `${count} ${count === 1 ? singular : plural}`;

/** Lo que se está por marcar: una vivienda (desde su fila) o todas las del filtro. */
interface IFollowUpTarget {
  dwellings: IDwellingResource[];
  type: TFollowUpEventType;
}

/*
  Con el filtro en una sola opción, el paso que sigue para todas (Thony, 2026-12-13): «Sin enviar» →
  marcarlas enviadas (después de mandar la lista), «Enviada» → atendidas. Con otro filtro, nada.
*/
const nextStepOf = (followUps: readonly EFollowUpStatus[]): TFollowUpEventType | null => {
  if (followUps.length !== 1) {
    return null;
  }
  if (followUps[0] === EFollowUpStatus.NOT_SENT) {
    return ECensusEventType.SENT;
  }
  return followUps[0] === EFollowUpStatus.SENT ? ECensusEventType.ATTENDED : null;
};

const stateWordOf = (type: TFollowUpEventType, count: number): string =>
  `${type === ECensusEventType.SENT ? "enviada" : "atendida"}${count === 1 ? "" : "s"}`;

const followUpTitleOf = ({ dwellings, type }: IFollowUpTarget): string =>
  dwellings.length === 1
    ? `¿Marcar la vivienda ${dwellings[0].code} como ${stateWordOf(type, 1)}?`
    : `¿Marcar ${dwellings.length} viviendas como ${stateWordOf(type, dwellings.length)}?`;

const followUpDescriptionOf = ({ dwellings, type }: IFollowUpTarget): string => {
  const isOne = dwellings.length === 1;
  return type === ECensusEventType.SENT
    ? `Queda en su historia que ${isOne ? "se envió" : "se enviaron"} a la municipalidad hoy, con tu nombre. Hazlo después de mandar la lista.`
    : `Queda en su historia que la municipalidad ${isOne ? "la" : "las"} atendió hoy, con tu nombre.`;
};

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
  const MarkFollowUp = useMarkFollowUp();
  const [followUpTarget, setFollowUpTarget] = useState<IFollowUpTarget | null>(null);
  /* Siguen puestos al volver a la lista, hasta cerrar la pestaña (Thony, 2026-11-29). */
  const [filters, setFilters] = useSessionState<IDwellingFilters>(FILTERS_STORAGE_KEY, EMPTY_DWELLING_FILTERS);
  const showFilters = useBoolean();
  /* «Listado | Mapa» (Thony, 2026-11-29): también se recuerda hasta cerrar la pestaña. */
  const [{ view }, setViewState] = useSessionState<{ view: TDwellingView }>(VIEW_STORAGE_KEY, { view: "list" });
  const isMapView = view === "map";
  /* El pueblo elegido en el menú, como la tienda en id-pos: la página muestra solo lo suyo. */
  const populatedCenterId = useActivePopulatedCenter();
  const populatedCenter = populatedCenterById(populatedCenterId);

  /* Al entrar y con «Recargar» (Thony, 2026-11-29): las viviendas y las solicitudes por revisar. */
  const loadAll = (signal?: AbortSignal) => {
    ListDwellings.handler(signal);
    ListSubmissions.handler(signal);
  };

  useEffect(() => {
    const controller = new AbortController();
    loadAll(controller.signal);
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pendingCount = (ListSubmissions.submissions ?? []).filter(
    (submission) =>
      submission.status === ECensusSubmissionStatus.PENDING &&
      isInPopulatedCenter(submission.neighborhood.id, populatedCenterId),
  ).length;

  const isLoading = ListDwellings.loading && ListDwellings.dwellings.length === 0;
  const dwellings = ListDwellings.dwellings.filter((dwelling) =>
    isInPopulatedCenter(dwelling.neighborhood.id, populatedCenterId),
  );
  /* Un barrio guardado de otro pueblo no cuenta: si no, al cambiar de pueblo no se vería ninguna. */
  const effectiveFilters: IDwellingFilters = {
    ...filters,
    neighborhoodIds: filters.neighborhoodIds.filter((id) => isInPopulatedCenter(id, populatedCenterId)),
  };
  const visible = dwellings.filter((dwelling) => matchesDwellingFilters(dwelling, effectiveFilters));
  const activeFilterCount = countActiveDwellingFilters(effectiveFilters);
  const pager = usePagination(visible, { initialPageSize: PAGE_SIZE_OPTIONS[0] });
  const hasContent = !isLoading && visible.length > 0;
  /* El mapa se queda aunque los filtros no dejen ninguna: su leyenda sirve para quitarlos. */
  const isMapShown = isMapView && !isLoading && dwellings.length > 0;

  /* Con otros filtros, la página actual puede no existir: se vuelve a la primera. */
  const handleFiltersChange = (next: IDwellingFilters) => {
    setFilters(next);
    pager.resetPage();
  };

  const handleSearchChange = (event: ChangeEvent<HTMLInputElement>) =>
    handleFiltersChange({ ...filters, term: event.target.value });

  const clearFilters = () => handleFiltersChange(EMPTY_DWELLING_FILTERS);

  /* Desde el aviso del mapa: al listado, con las que no tienen ubicación, para ponérsela. */
  const showMissingLocation = () => {
    handleFiltersChange({
      ...filters,
      missing: filters.missing.includes(EMissingData.LOCATION)
        ? filters.missing
        : [...filters.missing, EMissingData.LOCATION],
    });
    setViewState({ view: "list" });
  };

  const viewToggle = (
    <SegmentedTabs
      label="Ver como"
      options={VIEW_OPTIONS}
      value={view}
      onChange={(next) => setViewState({ view: next })}
      isLabelShown
    />
  );

  /*
    Directo a la vista previa de las fichas (Thony, 2026-12-13): casi todos piden fichas. Ahí están
    los datos del evento y el Excel. Antes, una ventana para elegir Excel o fichas (2026-12-01).
  */
  const renderExportButton = (size: "md" | "lg") => (
    <IconButton label="Descargar fichas o padrón" size={size} isBordered onClick={openSheets}>
      <DownloadIcon />
    </IconButton>
  );

  const reloadButton = (
    <IconButton label="Recargar" tone="muted" onClick={() => loadAll()}>
      <RefreshCw className={cn(ListDwellings.loading && "animate-spin motion-reduce:animate-none")} />
    </IconButton>
  );

  /* Compacto (44 px): el de 52 px se veía muy alto (Thony, 2026-11-29). */
  const searchInput = (
    <SearchInput
      isCompact
      placeholder="Buscar vivienda…"
      aria-label="Buscar vivienda por código, medidor o nombre de un integrante"
      value={filters.term}
      onChange={handleSearchChange}
    />
  );

  /* Con los filtros de la lista (se imprime lo que se está viendo) y los últimos datos del evento. */
  const openSheets = () => {
    const event = loadCensusEvent();
    navigate({
      to: "/viviendas/fichas",
      search: {
        ...toDwellingFilterSearch(effectiveFilters),
        centro: populatedCenterId ?? undefined,
        emergencia: event.emergencyType || undefined,
        fecha: event.eventDate || undefined,
        hora: event.eventTime || undefined,
      },
    });
  };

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

  /* Después de marcar, la lista se recarga: la historia y el filtro quedan al día. */
  const confirmFollowUp = async () => {
    if (!followUpTarget) {
      return;
    }
    const marked = await MarkFollowUp.handler({
      dwellingIds: followUpTarget.dwellings.map((dwelling) => dwelling.id),
      type: followUpTarget.type,
    });
    if (marked) {
      ListDwellings.handler();
    }
    setFollowUpTarget(null);
  };

  /* Enviada se vuelve a enviar si hace falta; una enviada se puede marcar atendida. */
  const followUpActionOf = (dwelling: IDwellingResource): IRowAction =>
    followUpStatusOf(dwelling.history) === EFollowUpStatus.SENT
      ? {
          icon: CircleCheck,
          label: "Marcar como atendida",
          onClick: () => setFollowUpTarget({ dwellings: [dwelling], type: ECensusEventType.ATTENDED }),
        }
      : {
          icon: Send,
          label: "Marcar como enviada",
          onClick: () => setFollowUpTarget({ dwellings: [dwelling], type: ECensusEventType.SENT }),
        };

  const buildActions = (dwelling: IDwellingResource): IRowAction[] => [
    { icon: Pencil, label: "Editar", inline: true, onClick: () => openEdit(dwelling) },
    followUpActionOf(dwelling),
    { icon: Trash2, label: "Eliminar", variant: "destructive", onClick: () => setDeleteTarget(dwelling) },
  ];

  const bulkStep = nextStepOf(effectiveFilters.followUps);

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
          titleAction={reloadButton}
          subtitle={dwellings.length > 0 ? pluralize(dwellings.length, "vivienda", "viviendas") : undefined}
          isLoadingSubtitle={isLoading}
          action={
            <div className="flex items-center gap-2">
              {/* En celular no entra en el encabezado: va en la barra del buscador. */}
              {dwellings.length > 0 && <div className="hidden md:block">{renderExportButton("lg")}</div>}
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

      <PageBox isFill>
        <Loadable
          isLoading={isLoading}
          className="space-y-4"
          skeleton={
            isMapView ? (
              <Skeleton className={cn(DWELLING_MAP_HEIGHT_CLASS, "w-full rounded-lg")} />
            ) : (
            <div className="space-y-1.5">
              <ResultsCounter from={0} to={0} total={0} isLoading className="text-xs" />
              <DwellingTable dwellings={[]} isLoading buildActions={buildActions} onOpen={openDetail} />
              <DwellingCardList dwellings={[]} isLoading buildActions={buildActions} onOpen={openDetail} />
            </div>
            )
          }
        >
          {/* Escritorio: el buscador y el estado en badges arriba (con «Quitar filtros»), y los demás filtros en una fila. */}
          {dwellings.length > 0 && (
            <div className="hidden space-y-3 md:block">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <div className="w-full max-w-sm">{searchInput}</div>
                {/* En el mapa, la leyenda ya filtra por estado. */}
                {!isMapView && <DwellingStatusFilter filters={filters} onChange={handleFiltersChange} />}
                <div className="ml-auto flex items-center gap-3">
                  {(activeFilterCount > 0 || filters.term) && (
                    <Button type="button" variant="link" onClick={clearFilters}>
                      Quitar filtros
                    </Button>
                  )}
                  {viewToggle}
                </div>
              </div>
              <DwellingFilterFields
                filters={effectiveFilters}
                populatedCenterId={populatedCenterId}
                onChange={handleFiltersChange}
                isRow
              />
            </div>
          )}

          {/* Celular: el buscador en su barra fija y, a su derecha, el botón que abre los filtros. */}
          {dwellings.length > 0 && (
            <StickyToolbar className="md:hidden">
              <div className="flex items-center gap-2">
                <div className="min-w-0 flex-1">{searchInput}</div>
                <FilterButton isCompact activeCount={activeFilterCount} onClick={showFilters.on} />
                {renderExportButton("md")}
              </div>
            </StickyToolbar>
          )}

          {!isLoading && !isMapView && dwellings.length > 0 && visible.length === 0 && (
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
              title={populatedCenter ? `Todavía no hay viviendas en ${populatedCenter.name}` : "Todavía no hay viviendas"}
              description="Registra cada vivienda donde viva alguien, con sus familias y personas."
              action={
                <Button type="button" variant="link" onClick={openCreate}>
                  Registrar la primera
                </Button>
              }
            />
          )}

          {isMapShown && (
            <DwellingMapView
              dwellings={dwellings}
              filters={effectiveFilters}
              onFiltersChange={handleFiltersChange}
              onShowMissingLocation={showMissingLocation}
            />
          )}

          {hasContent && !isMapView && (
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <ResultsCounter
                  from={pager.rangeStart}
                  to={pager.rangeEnd}
                  total={pager.totalItems}
                  className="text-xs"
                />
                {/* Todas las del filtro, no solo las de esta página. */}
                {bulkStep && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setFollowUpTarget({ dwellings: visible, type: bulkStep })}
                  >
                    {bulkStep === ECensusEventType.SENT ? <Send /> : <CircleCheck />}
                    {`Marcar ${visible.length === 1 ? "como" : `las ${visible.length} como`} ${stateWordOf(bulkStep, visible.length)}`}
                  </Button>
                )}
              </div>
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

      {/* Celular: «Listado | Mapa» como botón flotante con el ícono de la otra vista (Thony, 2026-11-29). */}
      {dwellings.length > 0 && (
        <FloatingActionButton
          label={isMapView ? "Ver listado" : "Ver mapa"}
          icon={isMapView ? List : MapIcon}
          onClick={() => setViewState({ view: isMapView ? "list" : "map" })}
        />
      )}

      <DwellingFiltersModal
        open={showFilters.active}
        filters={effectiveFilters}
        populatedCenterId={populatedCenterId}
        resultCount={visible.length}
        onChange={handleFiltersChange}
        onClose={showFilters.off}
      />

      <DwellingFormModal
        open={showForm.active}
        dwelling={editTarget}
        populatedCenterId={populatedCenterId}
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

      <ConfirmModal
        open={followUpTarget !== null}
        title={followUpTarget ? followUpTitleOf(followUpTarget) : ""}
        description={followUpTarget ? followUpDescriptionOf(followUpTarget) : undefined}
        confirmLabel={
          followUpTarget
            ? `Marcar como ${stateWordOf(followUpTarget.type, followUpTarget.dwellings.length)}`
            : undefined
        }
        loading={MarkFollowUp.loading}
        onConfirm={confirmFollowUp}
        onCancel={() => setFollowUpTarget(null)}
      />
    </PageContainer>
  );
}
