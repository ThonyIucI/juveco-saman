import { Button, buttonVariants } from "@juveco/ui/components/button";
import { todayInLima } from "@juveco/shared/dates";
import { DWELLING_STATUS_SEVERITY } from "@juveco/shared/dwellings";
import { type TPopulatedCenterId, populatedCenterById } from "@juveco/shared/neighborhoods";
import { Link, createFileRoute } from "@tanstack/react-router";
import { ChevronLeft, Loader2, Printer, TriangleAlert } from "lucide-react";
import { useEffect } from "react";

import Loadable from "@/common/components/loadable";
import { isInPopulatedCenter } from "@/common/hooks/use-active-populated-center";
import { useListCensusSubmissionSheets } from "@/modules/census/hooks/use-census-submissions";
import {
  censusSubmissionPhotoUrl,
  listCensusSubmissionPhotosRequest,
} from "@/modules/census/services/census.service";
import { submissionSheetsOf } from "@/modules/census/utils/submission-sheets";
import CensusSheet from "@/modules/dwellings/components/census-sheet";
import CensusSheetsPreview from "@/modules/dwellings/components/census-sheets-preview";
import CensusSheetsSkeleton from "@/modules/dwellings/components/census-sheets-skeleton";
import { useDwellingsPhotos } from "@/modules/dwellings/hooks/use-dwellings-photos";
import type { ICensusEvent } from "@/modules/dwellings/utils/census-event";
import { CENSUS_SHEET_PRINT_CSS } from "@/modules/dwellings/utils/census-sheet-print";

interface ISubmissionSheetsSearch {
  centro?: string;
}

/* Las solicitudes no traen los datos del evento: esas filas no salen. */
const NO_EVENT: ICensusEvent = { emergencyType: "", eventDate: "", eventTime: "" };

const pluralize = (count: number, singular: string, plural: string) =>
  `${count} ${count === 1 ? singular : plural}`;

export const Route = createFileRoute("/_app/viviendas/solicitudes/fichas")({
  validateSearch: (search: Record<string, unknown>): ISubmissionSheetsSearch => ({
    centro: typeof search.centro === "string" && search.centro !== "" ? search.centro : undefined,
  }),
  component: SubmissionSheetsPage,
});

/**
 * Las fichas de las solicitudes pendientes y en revisión (Thony, 2026-12-09), para compartirlas
 * con colegas de otros pueblos: la misma ficha que las viviendas, con el código de la solicitud y,
 * arriba, el número de contacto de la familia. Las aprobadas ya salen en las fichas de viviendas.
 */
function SubmissionSheetsPage() {
  const search = Route.useSearch();
  const List = useListCensusSubmissionSheets();
  const Photos = useDwellingsPhotos(listCensusSubmissionPhotosRequest);
  const populatedCenterId = (populatedCenterById(search.centro ?? null)?.id ?? null) as TPopulatedCenterId | null;
  const placeName = populatedCenterById(populatedCenterId)?.name ?? "Todos los centros poblados";

  useEffect(() => {
    const controller = new AbortController();
    List.handler(controller.signal);
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* Primero las más dañadas, como en las fichas de viviendas; con el mismo daño, por llegada. */
  const today = todayInLima();
  const submissions = (List.submissions ?? [])
    .filter((submission) => isInPopulatedCenter(submission.payload.dwelling.neighborhoodId, populatedCenterId))
    .sort(
      (a, b) =>
        DWELLING_STATUS_SEVERITY[b.payload.dwelling.status] - DWELLING_STATUS_SEVERITY[a.payload.dwelling.status] ||
        a.createdAt.localeCompare(b.createdAt),
    );
  const sheets = submissions.flatMap((submission) => submissionSheetsOf(submission, today));
  const isLoadingPhotos = Photos.pendingCount > 0;

  /* Con la lista ya cargada, las evidencias de las que tienen fotos, una vez cada una. */
  useEffect(() => {
    const photoIds = submissions.filter((submission) => submission.hasPhotos).map((submission) => submission.id);
    if (List.submissions && photoIds.length > 0) {
      void Photos.handler(photoIds);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [List.submissions]);

  return (
    <div className="min-h-svh bg-page print:bg-white">
      <style>{CENSUS_SHEET_PRINT_CSS}</style>

      <div className="sticky top-0 z-10 flex flex-wrap items-center gap-3 border-b border-border bg-card px-4 py-3 print:hidden">
        <Link to="/viviendas/solicitudes" className={buttonVariants({ variant: "outline" })}>
          <ChevronLeft />
          Solicitudes
        </Link>
        <div className="min-w-0 flex-1">
          <h1 className="font-heading text-lg font-semibold text-foreground">Fichas de solicitudes</h1>
          <p className="text-sm text-muted-foreground">
            {placeName}
            {List.submissions && `: ${pluralize(sheets.length, "ficha", "fichas")}, pendientes y en revisión`}
          </p>
        </div>
        {/* Se imprime cuando ya llegaron las evidencias: si no, saldrían hojas sin fotos. */}
        <Button type="button" disabled={sheets.length === 0 || isLoadingPhotos} onClick={() => window.print()}>
          {isLoadingPhotos ? <Loader2 className="animate-spin motion-reduce:animate-none" /> : <Printer />}
          {isLoadingPhotos ? "Cargando evidencias…" : "Imprimir o guardar PDF"}
        </Button>
        {Photos.failedIds.length > 0 && (
          <p role="status" className="flex w-full items-center gap-1.5 text-sm font-medium text-yellow">
            <TriangleAlert aria-hidden className="size-4 shrink-0" />
            {`No se pudieron cargar las evidencias de ${pluralize(Photos.failedIds.length, "solicitud", "solicitudes")}. Recarga la página para intentar de nuevo.`}
          </p>
        )}
      </div>

      <Loadable isLoading={List.loading && !List.submissions} skeleton={<CensusSheetsSkeleton />}>
        {sheets.length === 0 ? (
          <p className="p-8 text-center text-muted-foreground print:hidden">
            {`No hay solicitudes pendientes ni en revisión en ${placeName}.`}
          </p>
        ) : (
          <CensusSheetsPreview>
            {sheets.map((sheet) => (
              <CensusSheet
                key={sheet.key}
                dwelling={sheet.dwelling}
                familyCount={sheet.familyCount}
                family={sheet.family}
                familyIndex={sheet.familyIndex}
                event={NO_EVENT}
                photos={sheet.hasPhotos ? Photos.photosByDwelling.get(sheet.submissionId) : []}
                photoUrlOf={(photoId) => censusSubmissionPhotoUrl(sheet.submissionId, photoId)}
                codeLabel="Solicitud"
                contact={sheet.contact}
              />
            ))}
          </CensusSheetsPreview>
        )}
      </Loadable>
    </div>
  );
}
