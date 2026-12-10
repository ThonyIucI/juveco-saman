import {
  type ICensusSubmissionResource,
  ECensusSubmissionStatus,
  submissionReferenceOf,
} from "@juveco/shared/census-submissions";
import { Button } from "@juveco/ui/components/button";
import { IconButton } from "@juveco/ui/components/icon-button";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Inbox, Search } from "lucide-react";
import { type ChangeEvent, useEffect, useState } from "react";

import CountTabs,{ type ICountTabOption } from "@/common/components/count-tabs";
import EmptyState from "@/common/components/empty-state";
import DownloadIcon from "@/common/components/icons/download-icon";
import ListPagination, { ResultsCounter } from "@/common/components/list-pagination";
import Loadable from "@/common/components/loadable";
import PageBox from "@/common/components/page-box";
import PageContainer from "@/common/components/page-container";
import PageHeader from "@/common/components/page-header";
import PlaceFilterSelects from "@/common/components/place-filter-selects";
import SearchInput from "@/common/components/search-input";
import { isInPopulatedCenter, useActivePopulatedCenter } from "@/common/hooks/use-active-populated-center";
import { usePagination } from "@/common/hooks/use-pagination";
import { useSessionState } from "@/common/hooks/use-session-state";
import { SubmissionCardList, SubmissionTable } from "@/modules/census/components/submission-list";
import {
  useListCensusSubmissions,
  useMarkCensusSubmissionNotified,
} from "@/modules/census/hooks/use-census-submissions";

export const Route = createFileRoute("/_app/viviendas/solicitudes/")({
  component: SubmissionsPage,
});

const PAGE_SIZE_OPTIONS = [10, 20, 50];
/* Entrar a revisar una y volver no borra el barrio ni la página (Thony, 2026-11-30: va por barrios). */
const FILTERS_STORAGE_KEY = "juveco:submission-filters";
const PAGINATION_STORAGE_KEY = "juveco:submission-pagination";

/* Sin tildes ni mayúsculas, y sin guiones ni espacios: «s-4f2a9c», «S 4F2A9C» y «4f2a9c» encuentran lo mismo. */
const normalize = (text: string): string =>
  text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
const compact = (text: string): string => normalize(text).replace(/[\s-]/g, "");

/*
  Por código (el que va en el mensaje a la familia, para encontrar a cuál responden: Thony,
  2026-12-01), por jefe(a) o por quién la envió.
*/
const matchesTerm = (submission: ICensusSubmissionResource, term: string): boolean => {
  const query = normalize(term.trim());
  if (!query) {
    return true;
  }
  return (
    compact(submissionReferenceOf(submission.id)).includes(compact(query)) ||
    normalize(submission.headName).includes(query) ||
    normalize(submission.submitterName).includes(query)
  );
};

const pendingLabel = (count: number) =>
  count === 0 ? "Nada por revisar" : count === 1 ? "1 por revisar" : `${count} por revisar`;

/* Como los tabs de pago de los bingos: «Pendientes» siempre; las otras, solo si hay alguna. */
/* «En revisión» con su propio tab (Thony, 2026-12-08): ya se le escribió a la familia y se espera su respuesta. */
const STATUS_TABS = [
  ECensusSubmissionStatus.PENDING,
  ECensusSubmissionStatus.IN_REVIEW,
  ECensusSubmissionStatus.APPROVED,
  ECensusSubmissionStatus.REJECTED,
] as const;
type TStatusTab = (typeof STATUS_TABS)[number];

const statusTabLabels: Record<TStatusTab, string> = {
  [ECensusSubmissionStatus.PENDING]: "Pendientes",
  [ECensusSubmissionStatus.IN_REVIEW]: "En revisión",
  [ECensusSubmissionStatus.APPROVED]: "Aprobadas",
  [ECensusSubmissionStatus.REJECTED]: "Rechazadas",
};

/* «Nada por revisar» en pendientes sin búsqueda: es lo normal, no un lugar vacío. */
const emptyTitle = (term: string, tab: TStatusTab, hasPlaceSubmissions: boolean): string => {
  if (term) {
    return `Sin resultados para "${term}"`;
  }
  if (!hasPlaceSubmissions) {
    return "Ninguna solicitud de este lugar";
  }
  return tab === ECensusSubmissionStatus.PENDING ? "Nada por revisar" : `Ninguna ${statusTabLabels[tab].toLowerCase()}`;
};

const isStatusTab = (value: string | undefined): value is TStatusTab =>
  STATUS_TABS.some((status) => status === value);

/**
 * Solicitudes del formulario público (/censo), de la más antigua a la más reciente (se atienden
 * por orden de llegada) y separadas por estado. Tocar una abre la revisión, donde se aprueba
 * (entra al censo como vivienda) o se rechaza con motivo.
 */
function SubmissionsPage() {
  const navigate = useNavigate();
  const ListSubmissions = useListCensusSubmissions();

  useEffect(() => {
    const controller = new AbortController();
    ListSubmissions.handler(controller.signal);
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /*
    Solo las del pueblo elegido (el del menú, que también se cambia aquí) y, en Samán, del barrio
    filtrado (2026-11-30). Un barrio de otro pueblo no cuenta.
  */
  const populatedCenterId = useActivePopulatedCenter();
  const [filters, setFilters] = useSessionState<{ neighborhoodId: string; term?: string; status?: string }>(
    FILTERS_STORAGE_KEY,
    { neighborhoodId: "", term: "", status: ECensusSubmissionStatus.PENDING },
  );
  const { neighborhoodId } = filters;
  /* Lo guardado antes del buscador (o de los tabs) no trae `term` ni `status`. */
  const term = filters.term ?? "";
  const barrioFilter = isInPopulatedCenter(neighborhoodId || null, populatedCenterId) ? neighborhoodId : "";
  const allSubmissions = ListSubmissions.submissions ?? [];
  const placeSubmissions = allSubmissions.filter(
    (submission) =>
      isInPopulatedCenter(submission.neighborhood.id, populatedCenterId) &&
      (!barrioFilter || submission.neighborhood.id === barrioFilter),
  );
  /* Lugar y búsqueda primero: los contadores de los tabs cuentan sobre lo que queda. */
  const matching = placeSubmissions.filter((submission) => matchesTerm(submission, term));
  const countOf = (tab: TStatusTab, list: ICensusSubmissionResource[]) =>
    list.filter((submission) => submission.status === tab).length;
  const tabs = STATUS_TABS.filter(
    (status) => status === ECensusSubmissionStatus.PENDING || countOf(status, placeSubmissions) > 0,
  );
  const currentTab: TStatusTab =
    isStatusTab(filters.status) && tabs.includes(filters.status) ? filters.status : ECensusSubmissionStatus.PENDING;
  const isPendingTab = currentTab === ECensusSubmissionStatus.PENDING;
  const submissions = matching.filter((submission) => submission.status === currentTab);
  const isLoading = ListSubmissions.loading && ListSubmissions.submissions === null;
  /* «Por revisar»: las que nadie ha visto (las en revisión ya se atendieron y esperan a la familia). */
  const pendingCount = placeSubmissions.filter(
    (submission) => submission.status === ECensusSubmissionStatus.PENDING,
  ).length;
  const tabOptions: ICountTabOption<TStatusTab>[] = tabs.map((status) => ({
    value: status,
    label: statusTabLabels[status],
    count: countOf(status, matching),
  }));
  /* Si en este tab no hay nada de lo buscado, el primer otro tab donde sí haya. */
  const otherTabWithResults = tabOptions.find((option) => option.value !== currentTab && option.count > 0);
  const pager = usePagination(submissions, {
    initialPageSize: PAGE_SIZE_OPTIONS[0],
    storageKey: PAGINATION_STORAGE_KEY,
  });

  /* Con otro filtro, la página actual puede no existir: se vuelve a la primera. */
  const changeNeighborhood = (next: string) => {
    setFilters({ ...filters, neighborhoodId: next });
    pager.resetPage();
  };

  const changeTerm = (event: ChangeEvent<HTMLInputElement>) => {
    setFilters({ ...filters, term: event.target.value });
    pager.resetPage();
  };

  const changeTab = (status: TStatusTab) => {
    setFilters({ ...filters, status });
    pager.resetPage();
  };

  const openReview = (submission: ICensusSubmissionResource) =>
    navigate({ to: "/viviendas/solicitudes/$submissionId", params: { submissionId: submission.id } });

  /* Ya se le mandó a la familia el mensaje de confirmación: pasa a «En revisión», detrás de las sin ver. */
  const MarkNotified = useMarkCensusSubmissionNotified();
  const [notifyingId, setNotifyingId] = useState<string | null>(null);
  const markNotified = async (submission: ICensusSubmissionResource) => {
    if (notifyingId) {
      return;
    }
    setNotifyingId(submission.id);
    const updated = await MarkNotified.handler(submission.id);
    setNotifyingId(null);
    if (updated) {
      ListSubmissions.onStatusChange(submission.id, updated.status);
    }
  };
  const listActions = isPendingTab ? { onMarkNotified: markNotified, notifyingId } : {};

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
          title="Solicitudes del censo"
          back={{ label: "Volver a las viviendas", onClick: () => navigate({ to: "/viviendas" }) }}
          subtitle={placeSubmissions.length > 0 ? pendingLabel(pendingCount) : undefined}
          isLoadingSubtitle={isLoading}
          /* En escritorio, los filtros de lugar en el encabezado, a la derecha (Thony, 2026-11-30). */
          action={
            allSubmissions.length > 0 && (
              <div className="flex items-center gap-2">
                <PlaceFilterSelects
                  isInline
                  neighborhoodId={barrioFilter}
                  onNeighborhoodChange={changeNeighborhood}
                  className="hidden md:flex"
                />
                {/* Las fichas de las pendientes y en revisión del pueblo elegido, con su contacto (2026-12-09). */}
                <IconButton
                  label="Descargar fichas de las pendientes y en revisión"
                  isBordered
                  onClick={() =>
                    navigate({ to: "/viviendas/solicitudes/fichas", search: { centro: populatedCenterId ?? undefined } })
                  }
                >
                  <DownloadIcon />
                </IconButton>
              </div>
            )
          }
        />
      </PageBox>

      <PageBox isFill>
        <Loadable
          isLoading={isLoading}
          skeleton={
            <div className="space-y-1.5">
              <ResultsCounter from={0} to={0} total={0} isLoading className="text-xs" />
              <SubmissionTable submissions={[]} isLoading onOpen={openReview} {...listActions} />
              <SubmissionCardList submissions={[]} isLoading onOpen={openReview} />
            </div>
          }
        >
          {!isLoading && allSubmissions.length > 0 && (
            /* Escritorio: el buscador a la izquierda y los tabs a su lado, a la derecha (como en bingos). */
            <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div className="md:w-full md:max-w-sm">
                <SearchInput
                  isCompact
                  placeholder="Buscar solicitud…"
                  aria-label="Buscar solicitud por código, jefe(a) o quién la envió"
                  value={term}
                  onChange={changeTerm}
                />
              </div>
              {/* Celular: a la vista, no dentro de un botón de filtros (Thony, 2026-11-30). */}
              <PlaceFilterSelects
                neighborhoodId={barrioFilter}
                onNeighborhoodChange={changeNeighborhood}
                className="md:hidden"
              />
              {/* Con solo pendientes no hay nada que alternar. */}
              {tabs.length > 1 && (
                <CountTabs
                  label="Estado de la solicitud"
                  options={tabOptions}
                  value={currentTab}
                  onChange={changeTab}
                  className="md:shrink-0"
                />
              )}
            </div>
          )}

          {!isLoading && allSubmissions.length > 0 && submissions.length === 0 && (
            <EmptyState
              icon={term.trim() ? Search : Inbox}
              title={emptyTitle(term.trim(), currentTab, placeSubmissions.length > 0)}
              action={
                otherTabWithResults && (
                  <Button type="button" variant="link" onClick={() => changeTab(otherTabWithResults.value)}>
                    Ver {otherTabWithResults.count} en {otherTabWithResults.label}
                  </Button>
                )
              }
            />
          )}

          {!isLoading && allSubmissions.length === 0 && (
            <EmptyState
              icon={Inbox}
              title="Todavía no llegan solicitudes"
              description="Lo que envíen desde el formulario público del censo aparece aquí para revisarlo."
            />
          )}

          {!isLoading && submissions.length > 0 && (
            <div className="space-y-1.5">
              <ResultsCounter from={pager.rangeStart} to={pager.rangeEnd} total={pager.totalItems} className="text-xs" />
              <SubmissionTable submissions={pager.pagedItems} isLoading={false} onOpen={openReview} {...listActions} />
              <SubmissionCardList
                submissions={pager.pagedItems}
                isLoading={false}
                onOpen={openReview}
                {...listActions}
              />
              <div className="rounded-xl bg-card px-4 py-3 shadow-card">{pagination}</div>
            </div>
          )}
        </Loadable>
      </PageBox>
    </PageContainer>
  );
}
