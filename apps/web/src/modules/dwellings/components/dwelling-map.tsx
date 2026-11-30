import { EDwellingStatus } from "@juveco/shared/dwellings";
import { mapCenterOf } from "@juveco/shared/neighborhoods";
import { type DivIcon, divIcon, latLngBounds } from "leaflet";
import "leaflet/dist/leaflet.css";
import { useEffect, useMemo, useState } from "react";
import { MapContainer, Marker, TileLayer, Tooltip, useMap, useMapEvents } from "react-leaflet";

import { type ILocatedDwelling, dwellingMapName } from "@/modules/dwellings/utils/dwelling-map";
import { STATUS_PIN_CLASS } from "@/modules/dwellings/utils/dwelling-status-styles";
import { MAP_MAX_ZOOM, TILE_LAYERS, type TMapLayer } from "@/modules/dwellings/utils/map-layers";

const DEFAULT_MAP_CENTER = mapCenterOf(null);
/* Desde lejos solo los pines; los nombres aparecen al acercarse, para que no se tapen. */
const LABEL_MIN_ZOOM = 17;
/* Al encuadrar, no tan cerca aunque haya una sola vivienda. */
const FIT_MAX_ZOOM = 18;
const FIT_PADDING: [number, number] = [40, 40];
/* El pin en gota (Thony, 2026-11-29: más propio de un mapa que un punto), del tamaño de un dedo. */
const PIN_WIDTH = 28;
const PIN_HEIGHT = 36;
const PIN_SVG_PATH = "M12 0C5.37 0 0 5.2 0 11.6 0 20.3 12 32 12 32s12-11.7 12-20.4C24 5.2 18.63 0 12 0z";

/* Un ícono por estado, hecho una vez: la gota de color con borde y centro blancos. Sin texto de la gente. */
const PIN_ICONS = Object.fromEntries(
  Object.values(EDwellingStatus).map((status) => [
    status,
    divIcon({
      className: "",
      html: `<svg viewBox="-1.5 -1.5 27 35" class="size-full drop-shadow-md ${STATUS_PIN_CLASS[status]}" aria-hidden="true"><path d="${PIN_SVG_PATH}" fill="currentColor" stroke="white" stroke-width="2"/><circle cx="12" cy="11.6" r="4.2" fill="white"/></svg>`,
      iconSize: [PIN_WIDTH, PIN_HEIGHT],
      /* La punta de la gota cae justo en la casa. */
      iconAnchor: [PIN_WIDTH / 2, PIN_HEIGHT],
      /* El nombre, a la derecha de la cabeza del pin. */
      tooltipAnchor: [PIN_WIDTH / 2, -PIN_HEIGHT * 0.65],
    }),
  ]),
) as Record<EDwellingStatus, DivIcon>;

/* Al pasar a pantalla completa (o rotar el celular) el contenedor cambia: Leaflet debe enterarse. */
function FollowContainerSize() {
  const map = useMap();
  useEffect(() => {
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(map.getContainer());
    return () => observer.disconnect();
  }, [map]);
  return null;
}

/* Encuadra los pines al abrir y cada vez que los filtros cambian cuáles se ven. */
function FitToDwellings({ dwellings }: { dwellings: ILocatedDwelling[] }) {
  const map = useMap();
  const key = dwellings.map((dwelling) => dwelling.id).join(",");

  useEffect(() => {
    if (dwellings.length === 0) {
      return;
    }
    const bounds = latLngBounds(dwellings.map((dwelling) => [dwelling.latitude, dwelling.longitude]));
    map.fitBounds(bounds, { padding: FIT_PADDING, maxZoom: FIT_MAX_ZOOM });
    // Solo cuando cambia qué viviendas se ven.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return null;
}

function TrackZoom({ onZoom }: { onZoom: (zoom: number) => void }) {
  const map = useMapEvents({ zoomend: () => onZoom(map.getZoom()) });
  return null;
}

interface IDwellingMapProps {
  dwellings: ILocatedDwelling[];
  layer: TMapLayer;
  onSelect: (dwelling: ILocatedDwelling) => void;
}

/**
 * Las viviendas en el mapa (Thony, 2026-11-29): un pin del color de su estado y, de cerca, el
 * nombre de la familia. Tocar un pin abre su resumen. Se carga con import dinámico (trae Leaflet).
 */
export default function DwellingMap({ dwellings, layer, onSelect }: IDwellingMapProps) {
  const [zoom, setZoom] = useState(DEFAULT_MAP_CENTER.zoom);
  const tileLayer = TILE_LAYERS[layer];
  const isLabelShown = zoom >= LABEL_MIN_ZOOM;

  const handlers = useMemo(
    () => new Map(dwellings.map((dwelling) => [dwelling.id, { click: () => onSelect(dwelling) }])),
    [dwellings, onSelect],
  );

  return (
    <MapContainer
      /* Mientras no hay pines, el distrito; con pines, `FitToDwellings` los encuadra. */
      center={[DEFAULT_MAP_CENTER.latitude, DEFAULT_MAP_CENTER.longitude]}
      zoom={DEFAULT_MAP_CENTER.zoom}
      maxZoom={MAP_MAX_ZOOM}
      scrollWheelZoom
      /* `isolate`: los paneles de Leaflet (z-index hasta 1000) no pasan por encima del menú ni de las modales. */
      className="isolate size-full rounded-lg"
    >
      <TileLayer key={layer} url={tileLayer.url} attribution={tileLayer.attribution} maxZoom={MAP_MAX_ZOOM} />
      <FitToDwellings dwellings={dwellings} />
      <TrackZoom onZoom={setZoom} />
      <FollowContainerSize />
      {dwellings.map((dwelling) => {
        const name = dwellingMapName(dwelling);
        return (
          <Marker
            key={dwelling.id}
            position={[dwelling.latitude, dwelling.longitude]}
            icon={PIN_ICONS[dwelling.status]}
            title={name}
            alt={name}
            eventHandlers={handlers.get(dwelling.id)}
          >
            {isLabelShown && (
              /* El CSS de Leaflet va fuera de las capas de Tailwind: hace falta `!` para ganarle. */
              <Tooltip permanent direction="right" className="font-medium!">
                {name}
              </Tooltip>
            )}
          </Marker>
        );
      })}
    </MapContainer>
  );
}
