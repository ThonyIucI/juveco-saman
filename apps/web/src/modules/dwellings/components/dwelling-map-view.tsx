import { IconButton } from "@juveco/ui/components/icon-button";
import { Skeleton } from "@juveco/ui/components/skeleton";
import { cn } from "@juveco/ui/lib/utils";
import { EDwellingStatus, type IDwellingResource } from "@juveco/shared/dwellings";
import { MapPinOff, Maximize2, Minimize2 } from "lucide-react";
import { Suspense, lazy, useCallback, useEffect, useState } from "react";

import HorizontalScroller from "@/common/components/horizontal-scroller";
import { type ILocatedDwelling, isLocated } from "@/modules/dwellings/utils/dwelling-map";
import { type IDwellingFilters, matchesDwellingFilters } from "@/modules/dwellings/utils/dwelling-filters";
import type { TMapLayer } from "@/modules/dwellings/utils/map-layers";

import { StatusChip, toggleStatusFilter } from "./dwelling-filters";
import DwellingMapSummaryModal from "./dwelling-map-summary-modal";
import MapLayerToggle from "./map-layer-toggle";

/* Leaflet y su CSS viajan en un chunk aparte: solo se bajan al abrir el mapa. */
const DwellingMap = lazy(() => import("./dwelling-map"));

/* Alto del mapa: casi toda la pantalla, sin bajar de lo usable en un celular echado. */
export const DWELLING_MAP_HEIGHT_CLASS = "h-[calc(100dvh-15rem)] min-h-80";

/* Los botones sobre el mapa, con sombra para leerse encima de las calles o del satélite. */
const MAP_OVERLAY_CLASS = "bg-card shadow-elevated";

interface IDwellingMapViewProps {
  /** Todas las viviendas: aquí se aplican los filtros, para contar cada estado sin el filtro de estado. */
  dwellings: IDwellingResource[];
  filters: IDwellingFilters;
  onFiltersChange: (filters: IDwellingFilters) => void;
  /** Tocar el aviso: la lista con las que no tienen ubicación, para ponérsela. */
  onShowMissingLocation: () => void;
}

/**
 * La vista «Mapa» de Viviendas (Thony, 2026-11-29). Arriba, la leyenda en una sola fila que se
 * desliza: cada estado con cuántas hay, y tocarlo filtra por él. Sobre el mapa, «Calles |
 * Satélite» y la pantalla completa. Tocar un pin abre su resumen.
 */
export default function DwellingMapView({
  dwellings,
  filters,
  onFiltersChange,
  onShowMissingLocation,
}: IDwellingMapViewProps) {
  const [layer, setLayer] = useState<TMapLayer>("streets");
  const [selected, setSelected] = useState<ILocatedDwelling | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  /* Los demás filtros sí cuentan para los números de la leyenda; el de estado, no (si no, los otros quedarían en 0). */
  const withoutStatus = dwellings.filter((dwelling) => matchesDwellingFilters(dwelling, { ...filters, statuses: [] }));
  const visible = withoutStatus.filter(
    (dwelling) => filters.statuses.length === 0 || filters.statuses.includes(dwelling.status),
  );
  const located = visible.filter(isLocated);
  const missingCount = visible.length - located.length;

  /* Estable: el mapa no rehace los eventos de cada pin en cada render. */
  const select = useCallback((dwelling: ILocatedDwelling) => setSelected(dwelling), []);

  /* Escape sale de la pantalla completa (si no hay una modal abierta encima). */
  useEffect(() => {
    if (!isFullscreen || selected) {
      return;
    }
    const exitOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsFullscreen(false);
      }
    };
    window.addEventListener("keydown", exitOnEscape);
    return () => window.removeEventListener("keydown", exitOnEscape);
  }, [isFullscreen, selected]);

  return (
    <div
      className={cn(
        "space-y-3",
        /* Debajo de las modales (z-50), encima del menú inferior (z-30). */
        isFullscreen &&
          "fixed inset-0 z-40 flex flex-col space-y-0 gap-3 bg-background p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]",
      )}
    >
      <HorizontalScroller label="Estados de la vivienda" className="gap-1.5">
        {Object.values(EDwellingStatus).map((status) => (
          <StatusChip
            key={status}
            status={status}
            isOn={filters.statuses.includes(status)}
            count={withoutStatus.filter((dwelling) => dwelling.status === status && isLocated(dwelling)).length}
            onToggle={() => onFiltersChange(toggleStatusFilter(filters, status))}
          />
        ))}
      </HorizontalScroller>

      {missingCount > 0 && (
        <button
          type="button"
          onClick={onShowMissingLocation}
          className="flex w-full cursor-pointer items-center gap-3 rounded-lg border border-yellow/50 bg-yellow/10 px-3 py-2.5 text-left text-sm text-foreground transition-colors outline-none hover:bg-yellow/20 focus-visible:ring-4 focus-visible:ring-ring/30"
        >
          <MapPinOff aria-hidden className="size-4 shrink-0" />
          <span className="flex-1">
            {missingCount === 1 ? "1 vivienda sin ubicación" : `${missingCount} viviendas sin ubicación`}
          </span>
          <span className="font-semibold text-primary dark:text-blue-400">Ver cuáles</span>
        </button>
      )}

      <div className={cn("relative", isFullscreen ? "min-h-0 flex-1" : DWELLING_MAP_HEIGHT_CLASS)}>
        <Suspense fallback={<Skeleton className="size-full rounded-lg" />}>
          <DwellingMap dwellings={located} layer={layer} onSelect={select} />
        </Suspense>
        {/* Después del mapa en el DOM: queda encima de su capa aislada. */}
        <div className="absolute top-2.5 right-2.5 z-10 flex items-center gap-2">
          <MapLayerToggle value={layer} onChange={setLayer} className={MAP_OVERLAY_CLASS} />
          <IconButton
            label={isFullscreen ? "Salir de pantalla completa" : "Pantalla completa"}
            size="md"
            isBordered
            className={MAP_OVERLAY_CLASS}
            onClick={() => setIsFullscreen((current) => !current)}
          >
            {isFullscreen ? <Minimize2 /> : <Maximize2 />}
          </IconButton>
        </div>
      </div>

      <DwellingMapSummaryModal dwelling={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
