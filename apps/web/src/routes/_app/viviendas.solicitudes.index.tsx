import {
  type ICensusSubmissionResource,
  ECensusSubmissionStatus,
  submissionReferenceOf,
} from "@juveco/shared/census-submissions";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Inbox, Search } from "lucide-react";
import { type ChangeEvent, useEffect } from "react";

import EmptyState from "@/common/components/empty-state";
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
import { useListCensusSubmissions } from "@/modules/census/hooks/use-census-submissions";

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

/**
 * Solicitudes del formulario público (/censo): las pendientes arriba. Tocar una abre la revisión,
 * donde se aprueba (entra al censo como vivienda) o se rechaza con motivo.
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
  const [filters, setFilters] = useSessionState(FILTERS_STORAGE_KEY, { neighborhoodId: "", term: "" });
  const { neighborhoodId } = filters;
  /* Lo guardado antes del buscador no trae `term`. */
  const term = filters.term ?? "";
  const barrioFilter = isInPopulatedCenter(neighborhoodId || null, populatedCenterId) ? neighborhoodId : "";
  const allSubmissions = ListSubmissions.submissions ?? [];
  const placeSubmissions = allSubmissions.filter(
    (submission) =>
      isInPopulatedCenter(submission.neighborhood.id, populatedCenterId) &&
      (!barrioFilter || submission.neighborhood.id === barrioFilter),
  );
  const submissions = placeSubmissions.filter((submission) => matchesTerm(submission, term));
  const isLoading = ListSubmissions.loading && ListSubmissions.submissions === null;
  const pendingCount = placeSubmissions.filter((submission) => submission.status === ECensusSubmissionStatus.PENDING).length;
  const pager = usePagination(submissions, {
    initialPageSize: PAGE_SIZE_OPTIONS[0],
    storageKey: PAGINATION_STORAGE_KEY,
  });

  /* Con otro filtro, la página actual puede no existir: se vuelve a la primera. */
  const changeNeighborhood = (next: string) => {
    setFilters({ neighborhoodId: next, term });
    pager.resetPage();
  };

  const changeTerm = (event: ChangeEvent<HTMLInputElement>) => {
    setFilters({ neighborhoodId, term: event.target.value });
    pager.resetPage();
  };

  const openReview = (submission: ICensusSubmissionResource) =>
    navigate({ to: "/viviendas/solicitudes/$submissionId", params: { submissionId: submission.id } });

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
              <PlaceFilterSelects
                isInline
                neighborhoodId={barrioFilter}
                onNeighborhoodChange={changeNeighborhood}
                className="hidden md:flex"
              />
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
              <SubmissionTable submissions={[]} isLoading onOpen={openReview} />
              <SubmissionCardList submissions={[]} isLoading onOpen={openReview} />
            </div>
          }
        >
          {!isLoading && allSubmissions.length > 0 && (
            <div className="mb-4 space-y-3">
              <div className="md:max-w-sm">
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
            </div>
          )}

          {!isLoading && allSubmissions.length > 0 && submissions.length === 0 && (
            <EmptyState
              icon={term.trim() ? Search : Inbox}
              title={term.trim() ? `Sin resultados para "${term.trim()}"` : "Ninguna solicitud de este lugar"}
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
              <SubmissionTable submissions={pager.pagedItems} isLoading={false} onOpen={openReview} />
              <SubmissionCardList submissions={pager.pagedItems} isLoading={false} onOpen={openReview} />
              <div className="rounded-xl bg-card px-4 py-3 shadow-card">{pagination}</div>
            </div>
          )}
        </Loadable>
      </PageBox>
    </PageContainer>
  );
}
