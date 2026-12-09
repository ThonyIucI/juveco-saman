import { Button, buttonVariants } from "@juveco/ui/components/button";
import { Skeleton } from "@juveco/ui/components/skeleton";
import { Switch } from "@juveco/ui/components/switch";
import { EDwellingStatus } from "@juveco/shared/dwellings";
import { type TPopulatedCenterId, populatedCenterById } from "@juveco/shared/neighborhoods";
import { Link, createFileRoute } from "@tanstack/react-router";
import { ChevronLeft, Loader2, Printer, TriangleAlert } from "lucide-react";
import { useEffect } from "react";

import Loadable from "@/common/components/loadable";
import { isInPopulatedCenter } from "@/common/hooks/use-active-populated-center";
import CensusSheet from "@/modules/dwellings/components/census-sheet";
import { useDwellingsPhotos } from "@/modules/dwellings/hooks/use-dwellings-photos";
import { useGetDwellingsExport } from "@/modules/dwellings/hooks/use-get-dwellings-export";
import type { ICensusEvent } from "@/modules/dwellings/utils/census-event";

/** Lo que llega de la ventana «Descargar padrón»: el pueblo y los datos del evento. */
interface ISheetsSearch {
  centro?: string;
  emergencia?: string;
  fecha?: string;
  hora?: string;
  /* «Solo con daño»: deja fuera las viviendas sin daño (Thony, 2026-12-08). */
  conDanio?: boolean;
}

const pluralize = (count: number, singular: string, plural: string) =>
  `${count} ${count === 1 ? singular : plural}`;

const textOf = (value: unknown): string | undefined => (typeof value === "string" && value !== "" ? value : undefined);

export const Route = createFileRoute("/_app/viviendas/fichas")({
  validateSearch: (search: Record<string, unknown>): ISheetsSearch => ({
    centro: textOf(search.centro),
    emergencia: textOf(search.emergencia),
    fecha: textOf(search.fecha),
    hora: textOf(search.hora),
    conDanio: search.conDanio === true || search.conDanio === "true" ? true : undefined,
  }),
  component: CensusSheetsPage,
});

/*
  A4 horizontal, como el formato. Cada familia empieza en una hoja nueva; si no entra en una, sigue
  en la siguiente sin cortar filas. La franja del título se imprime con su color (sin
  `print-color-adjust` el navegador quita los fondos). En pantalla se ven como hojas sobre fondo
  gris; la barra de arriba no se imprime.
*/
const PRINT_CSS = `
@page { size: A4 landscape; margin: 10mm; }
@media print {
  html, body { background: #fff !important; }
  .census-sheet-page { break-before: page; box-shadow: none !important; margin: 0 !important; padding: 0 !important; border: 0 !important; }
  .census-sheet-page:first-child { break-before: auto; }
  .census-sheet-page tr { break-inside: avoid; }
  .census-sheet-title { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  /* Cada evidencia en su hoja: 190 mm de alto útil (210 − 2 × 10 de margen), un poco menos por el pie. */
  .census-evidence-page { break-before: page; break-inside: avoid; display: flex; flex-direction: column; height: 185mm; margin: 0; }
  .census-evidence-image { flex: 1 1 auto; min-height: 0; width: 100%; object-fit: contain; }
}
`;

/**
 * Las fichas de empadronamiento de todas las familias del pueblo elegido (o de todos), una tras
 * otra (Thony, 2026-12-01). «Imprimir o guardar PDF» abre la impresión del navegador: ahí se elige
 * la impresora o «Guardar como PDF». Sin librerías de PDF: el navegador ya lo hace.
 */
function CensusSheetsPage() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const isOnlyDamaged = search.conDanio === true;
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

  /* Una ficha por familia con al menos una persona, en el orden de los códigos. */
  const sheets = (Export.dwellings ?? [])
    .filter((dwelling) => isInPopulatedCenter(dwelling.neighborhood.id, populatedCenterId))
    .filter((dwelling) => !isOnlyDamaged || dwelling.status !== EDwellingStatus.NONE)
    .flatMap((dwelling) =>
      dwelling.families
        .filter((family) => family.members.length > 0)
        .map((family, familyIndex) => ({ dwelling, family, familyIndex })),
    );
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
      <style>{PRINT_CSS}</style>

      <div className="sticky top-0 z-10 flex flex-wrap items-center gap-3 border-b border-border bg-card px-4 py-3 print:hidden">
        <Link to="/viviendas" className={buttonVariants({ variant: "outline" })}>
          <ChevronLeft />
          Viviendas
        </Link>
        <div className="min-w-0 flex-1">
          <h1 className="font-heading text-lg font-semibold text-foreground">Fichas de empadronamiento</h1>
          <p className="text-sm text-muted-foreground">
            {placeName}
            {Export.dwellings && `: ${pluralize(sheets.length, "ficha", "fichas")}`}
          </p>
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

      <Loadable isLoading={Export.loading && !Export.dwellings} skeleton={<SheetsSkeleton />}>
        {sheets.length === 0 ? (
          <p className="p-8 text-center text-muted-foreground print:hidden">
            {isOnlyDamaged
              ? `No hay familias en viviendas con daño en ${placeName}.`
              : `No hay familias registradas en ${placeName}.`}
          </p>
        ) : (
          <div className="mx-auto max-w-[297mm] space-y-6 p-4 text-[11px] text-black print:max-w-none print:space-y-0 print:p-0">
            {sheets.map(({ dwelling, family, familyIndex }) => (
              <CensusSheet
                key={family.id}
                dwelling={dwelling}
                family={family}
                familyIndex={familyIndex}
                event={event}
                photos={dwelling.photoCount > 0 ? Photos.photosByDwelling.get(dwelling.id) : []}
              />
            ))}
          </div>
        )}
      </Loadable>
    </div>
  );
}

/* La forma de una hoja: título, datos y la tabla de personas. */
function SheetsSkeleton() {
  return (
    <div className="mx-auto max-w-[297mm] space-y-6 p-4">
      {[0, 1].map((sheet) => (
        <div key={sheet} className="space-y-4 rounded-sm bg-white p-8 shadow-sm">
          <Skeleton className="mx-auto h-5 w-96" />
          <div className="grid grid-cols-2 gap-x-8 gap-y-2">
            {Array.from({ length: 8 }, (_, index) => (
              <Skeleton key={index} className="h-4" />
            ))}
          </div>
          <Skeleton className="h-48 w-full" />
        </div>
      ))}
    </div>
  );
}
