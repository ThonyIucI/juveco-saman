import { Button, buttonVariants } from "@juveco/ui/components/button";
import { Switch } from "@juveco/ui/components/switch";
import { DWELLING_STATUS_SEVERITY, EDwellingStatus } from "@juveco/shared/dwellings";
import { type TPopulatedCenterId, populatedCenterById } from "@juveco/shared/neighborhoods";
import { Link, createFileRoute } from "@tanstack/react-router";
import { ChevronLeft, Loader2, Printer, TriangleAlert } from "lucide-react";
import { useEffect } from "react";

import Loadable from "@/common/components/loadable";
import { isInPopulatedCenter } from "@/common/hooks/use-active-populated-center";
import CensusSheet from "@/modules/dwellings/components/census-sheet";
import CensusSheetsSkeleton from "@/modules/dwellings/components/census-sheets-skeleton";
import CensusSheetsSummary, { type ISummaryDwelling } from "@/modules/dwellings/components/census-sheets-summary";
import { useDwellingsPhotos } from "@/modules/dwellings/hooks/use-dwellings-photos";
import { useGetDwellingsExport } from "@/modules/dwellings/hooks/use-get-dwellings-export";
import { dwellingPhotoUrl } from "@/modules/dwellings/services/dwelling-photo.service";
import type { ICensusEvent } from "@/modules/dwellings/utils/census-event";
import { CENSUS_SHEET_PRINT_CSS, censusSheetOrderCss } from "@/modules/dwellings/utils/census-sheet-print";
import {
  type IDwellingFilterSearch,
  dwellingFiltersOf,
  validateDwellingFilterSearch,
} from "@/modules/dwellings/utils/dwelling-filter-search";
import { countActiveDwellingFilters, matchesDwellingFilters } from "@/modules/dwellings/utils/dwelling-filters";

/*
  Cómo se ordenan las fichas (ver `sheets`): se imprime arriba de cada hoja y en el Resumen. Con
  las palabras de Thony (2026-12-13): lo leen trabajadores del Estado, no desarrolladores.
*/
const SHEETS_ORDER_TEXT =
  "Las viviendas están ordenadas de mayor a menor daño; si tienen el mismo daño, se toma el orden por código.";

/** Lo que llega de la ventana «Descargar padrón»: el pueblo, los filtros de la lista y los datos del evento. */
interface ISheetsSearch extends IDwellingFilterSearch {
  centro?: string;
  emergencia?: string;
  fecha?: string;
  hora?: string;
  /* «Solo con daño»: deja fuera las viviendas sin daño (Thony, 2026-12-08). */
  conDanio?: boolean;
}

const pluralize = (count: number, singular: string, plural: string) =>
  `${count} ${count === 1 ? singular : plural}`;

/* «2/25»; con varias familias, una letra por familia: «2-A/25», «2-B/25». */
const sheetNumberOf = (dwellingIndex: number, familyIndex: number, familyCount: number, total: number): string => {
  const letter = familyCount > 1 ? `-${String.fromCharCode(65 + familyIndex)}` : "";
  return `${dwellingIndex + 1}${letter}/${total}`;
};

const textOf = (value: unknown): string | undefined => (typeof value === "string" && value !== "" ? value : undefined);

export const Route = createFileRoute("/_app/viviendas/fichas")({
  validateSearch: (search: Record<string, unknown>): ISheetsSearch => ({
    ...validateDwellingFilterSearch(search),
    centro: textOf(search.centro),
    emergencia: textOf(search.emergencia),
    fecha: textOf(search.fecha),
    hora: textOf(search.hora),
    conDanio: search.conDanio === true || search.conDanio === "true" ? true : undefined,
  }),
  component: CensusSheetsPage,
});

/**
 * Las fichas de empadronamiento de todas las familias del pueblo elegido (o de todos), una tras
 * otra (Thony, 2026-12-01). «Imprimir o guardar PDF» abre la impresión del navegador: ahí se elige
 * la impresora o «Guardar como PDF». Sin librerías de PDF: el navegador ya lo hace.
 */
function CensusSheetsPage() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const isOnlyDamaged = search.conDanio === true;
  const filters = dwellingFiltersOf(search);
  const Export = useGetDwellingsExport();
  const Photos = useDwellingsPhotos();
  const populatedCenterId = (populatedCenterById(search.centro ?? null)?.id ?? null) as TPopulatedCenterId | null;
  const event: ICensusEvent = {
    emergencyType: search.emergencia ?? "",
    eventDate: search.fecha ?? "",
    eventTime: search.hora ?? "",
  };

  useEffect(() => {
    Export.handler();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /*
    Las viviendas que salen: las del pueblo, con los filtros que tenía la lista (Thony, 2026-12-13)
    y con al menos una familia con personas. Primero las más dañadas (destruidas, inhabitables,
    afectadas, sin daño) y, con el mismo daño, por código (Thony, 2026-12-09).
  */
  const printedDwellings = (Export.dwellings ?? [])
    .filter((dwelling) => isInPopulatedCenter(dwelling.neighborhood.id, populatedCenterId))
    .filter((dwelling) => !isOnlyDamaged || dwelling.status !== EDwellingStatus.NONE)
    .filter((dwelling) => matchesDwellingFilters(dwelling, filters))
    .sort(
      (a, b) =>
        DWELLING_STATUS_SEVERITY[b.status] - DWELLING_STATUS_SEVERITY[a.status] ||
        a.code.localeCompare(b.code, "es", { numeric: true }),
    )
    .map((dwelling) => ({ dwelling, families: dwelling.families.filter((family) => family.members.length > 0) }))
    .filter(({ families }) => families.length > 0);
  /* Una ficha por familia, numerada por vivienda: «2/25», o «2-A/25» y «2-B/25» si tiene dos familias. */
  const sheets = printedDwellings.flatMap(({ dwelling, families }, dwellingIndex) =>
    families.map((family, familyIndex) => ({
      dwelling,
      family,
      familyIndex,
      familyCount: families.length,
      sheetNumber: sheetNumberOf(dwellingIndex, familyIndex, families.length, printedDwellings.length),
    })),
  );
  const summaryDwellings: ISummaryDwelling[] = printedDwellings.map(({ dwelling, families }) => ({
    dwelling,
    familyCount: families.length,
    memberCount: families.reduce((total, family) => total + family.members.length, 0),
  }));
  const hasListFilters = countActiveDwellingFilters(filters) > 0 || filters.term.trim() !== "";
  const placeName = populatedCenterById(populatedCenterId)?.name ?? "Todos los centros poblados";
  /* Las viviendas de estas fichas que tienen fotos: sus evidencias se piden una sola vez cada una. */
  const photoDwellingIds = [
    ...new Set(sheets.filter(({ dwelling }) => dwelling.photoCount > 0).map(({ dwelling }) => dwelling.id)),
  ];
  const isLoadingPhotos = Photos.pendingCount > 0;

  /* Con el padrón ya cargado, las evidencias. Al quitar el filtro se piden las que faltan. */
  useEffect(() => {
    const missingIds = photoDwellingIds.filter((id) => !Photos.photosByDwelling.has(id));
    if (Export.dwellings && missingIds.length > 0) {
      void Photos.handler(missingIds);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [Export.dwellings, isOnlyDamaged]);

  const setOnlyDamaged = (isOn: boolean) =>
    navigate({ search: (previous) => ({ ...previous, conDanio: isOn || undefined }), replace: true });

  return (
    <div className="min-h-svh bg-page print:bg-white">
      <style>{CENSUS_SHEET_PRINT_CSS + censusSheetOrderCss(SHEETS_ORDER_TEXT)}</style>

      <div className="sticky top-0 z-10 flex flex-wrap items-center gap-3 border-b border-border bg-card px-4 py-3 print:hidden">
        <Link to="/viviendas" className={buttonVariants({ variant: "outline" })}>
          <ChevronLeft />
          Viviendas
        </Link>
        <div className="min-w-0 flex-1">
          <h1 className="font-heading text-lg font-semibold text-foreground">Fichas de empadronamiento</h1>
          <p className="text-sm text-muted-foreground">
            {placeName}
            {Export.dwellings &&
              `: ${pluralize(printedDwellings.length, "vivienda", "viviendas")}, ${pluralize(sheets.length, "ficha", "fichas")}`}
            {hasListFilters && " (con los filtros de la lista)"}
          </p>
          <p className="text-xs text-muted-foreground">{SHEETS_ORDER_TEXT}</p>
        </div>
        <label htmlFor="only-damaged" className="flex cursor-pointer items-center gap-2 text-sm text-foreground">
          <Switch id="only-damaged" checked={isOnlyDamaged} onCheckedChange={setOnlyDamaged} />
          Solo con daño
        </label>
        {/* Se imprime cuando ya llegaron las evidencias: si no, saldrían hojas sin fotos. */}
        <Button type="button" disabled={sheets.length === 0 || isLoadingPhotos} onClick={() => window.print()}>
          {isLoadingPhotos ? <Loader2 className="animate-spin motion-reduce:animate-none" /> : <Printer />}
          {isLoadingPhotos ? "Cargando evidencias…" : "Imprimir o guardar PDF"}
        </Button>
        {Photos.failedIds.length > 0 && (
          <p role="status" className="flex w-full items-center gap-1.5 text-sm font-medium text-yellow">
            <TriangleAlert aria-hidden className="size-4 shrink-0" />
            {`No se pudieron cargar las evidencias de ${pluralize(Photos.failedIds.length, "vivienda", "viviendas")}. Recarga la página para intentar de nuevo.`}
          </p>
        )}
      </div>

      <Loadable isLoading={Export.loading && !Export.dwellings} skeleton={<CensusSheetsSkeleton />}>
        {sheets.length === 0 ? (
          <p className="p-8 text-center text-muted-foreground print:hidden">
            {hasListFilters
              ? `Ninguna familia de ${placeName} coincide con los filtros de la lista.`
              : isOnlyDamaged
                ? `No hay familias en viviendas con daño en ${placeName}.`
                : `No hay familias registradas en ${placeName}.`}
          </p>
        ) : (
          <div className="mx-auto max-w-[297mm] space-y-6 p-4 text-[11px] text-black print:max-w-none print:space-y-0 print:p-0">
            <CensusSheetsSummary
              dwellings={summaryDwellings}
              filters={filters}
              populatedCenterId={populatedCenterId}
              isOnlyDamaged={isOnlyDamaged}
              orderText={SHEETS_ORDER_TEXT}
            />
            {sheets.map(({ dwelling, family, familyIndex, familyCount, sheetNumber }) => (
              <CensusSheet
                key={family.id}
                dwelling={dwelling}
                familyCount={familyCount}
                family={family}
                familyIndex={familyIndex}
                sheetNumber={sheetNumber}
                event={event}
                photos={dwelling.photoCount > 0 ? Photos.photosByDwelling.get(dwelling.id) : []}
                photoUrlOf={(photoId) => dwellingPhotoUrl(dwelling.id, photoId)}
              />
            ))}
          </div>
        )}
      </Loadable>
    </div>
  );
}
