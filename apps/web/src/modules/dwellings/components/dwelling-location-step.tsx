import { Button } from "@juveco/ui/components/button";
import { Skeleton } from "@juveco/ui/components/skeleton";
import { cn } from "@juveco/ui/lib/utils";
import { DWELLING_COORDINATE_DECIMALS } from "@juveco/shared/dwellings";
import { LocateFixed, MapPinOff, TriangleAlert } from "lucide-react";
import { Suspense, lazy, useEffect, useState } from "react";

import { type ICoordinates, LOCATION_PROBLEM_MESSAGES, useCurrentPosition } from "@/common/hooks/use-current-position";

import type { TMapLayer } from "@/modules/dwellings/utils/map-layers";

import type { IFlyTarget } from "./dwelling-location-map";
import LocationPermissionModal from "./location-permission-modal";
import MapLayerToggle from "./map-layer-toggle";

/* Leaflet y su CSS viajan en un chunk aparte: solo se bajan al llegar a este paso. */
const DwellingLocationMap = lazy(() => import("./dwelling-location-map"));

const formatCoordinate = (value: number) => value.toFixed(DWELLING_COORDINATE_DECIMALS);

/*
  Si el permiso de ubicación ya se decidió. Sin la API de permisos (Safari viejo) o fuera de https,
  `null`: se muestra la explicación igual y el hook dice qué pasó si no se pudo.
*/
const geolocationPermissionOf = async (): Promise<PermissionState | null> => {
  if (!window.isSecureContext || !navigator.permissions) {
    return null;
  }
  try {
    return (await navigator.permissions.query({ name: "geolocation" })).state;
  } catch {
    return null;
  }
};

/*
  La explicación sale una sola vez por visita a la página: si eligió «Ahora no», volver al paso no
  la repite. El botón sigue a mano para cuando quiera.
*/
let hasExplainedPermission = false;

interface IDwellingLocationStepProps {
  position: ICoordinates | null;
  /** El barrio o la zona de la vivienda: sin pin, el mapa abre en su pueblo. */
  neighborhoodId: string | null;
  onChange: (position: ICoordinates | null) => void;
  /** El texto del botón del GPS: en el formulario público, «Ubicarme». */
  locateLabel?: string;
}

/**
 * Paso «Ubicación»: mapa satelital (o de calles) con un pin que se mueve tocando o arrastrando.
 * Las coordenadas salen del pin; «Usar mi ubicación» lo lleva al GPS del celular.
 *
 * Al entrar sin pin ya se resuelve la ubicación (Thony, 2026-11-30: no tres clics para una
 * función): con permiso dado, busca de una vez; sin decidir, abre la explicación y su botón
 * dispara el aviso del navegador. El botón del paso busca directo, sin explicación de por medio.
 */
export default function DwellingLocationStep({
  position,
  neighborhoodId,
  onChange,
  locateLabel = "Usar mi ubicación",
}: IDwellingLocationStepProps) {
  const CurrentPosition = useCurrentPosition();
  const [layer, setLayer] = useState<TMapLayer>("streets");
  const [flyTarget, setFlyTarget] = useState<IFlyTarget | null>(null);
  const [isAskOpen, setIsAskOpen] = useState(false);

  const locate = async () => {
    if (CurrentPosition.loading) {
      return;
    }
    const found = await CurrentPosition.handler();
    if (found) {
      onChange(found);
      setFlyTarget((previous) => ({ ...found, id: (previous?.id ?? 0) + 1 }));
    }
  };

  const allowLocation = () => {
    setIsAskOpen(false);
    void locate();
  };

  /* Bloqueado no se abre nada solo: el botón muestra los pasos para desbloquearlo. */
  const resolveOnEnter = async () => {
    const state = await geolocationPermissionOf();
    if (state === "granted") {
      await locate();
      return;
    }
    if (state !== "denied" && !hasExplainedPermission) {
      hasExplainedPermission = true;
      setIsAskOpen(true);
    }
  };

  useEffect(() => {
    if (!position) {
      void resolveOnEnter();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button type="button" variant="outline" onClick={locate}>
          <LocateFixed className={cn(CurrentPosition.loading && "animate-pulse motion-reduce:animate-none")} />
          {CurrentPosition.loading ? "Buscando tu ubicación…" : locateLabel}
        </Button>

        <MapLayerToggle value={layer} onChange={setLayer} />
      </div>

      {/* Junto al mapa y sin irse solo: los pasos para desbloquear la ubicación hay que poder leerlos. */}
      {CurrentPosition.problem && (
        <p
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-yellow/50 bg-yellow/10 px-3 py-2.5 text-sm text-foreground"
        >
          <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
          {LOCATION_PROBLEM_MESSAGES[CurrentPosition.problem]}
        </p>
      )}

      <Suspense fallback={<Skeleton className="h-72 w-full rounded-lg sm:h-80" />}>
        <DwellingLocationMap
          position={position}
          neighborhoodId={neighborhoodId}
          layer={layer}
          flyTarget={flyTarget}
          onChange={onChange}
        />
      </Suspense>

      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <p className="text-muted-foreground">
          {position ? (
            <span className="font-mono font-semibold text-foreground tabular-nums">
              {formatCoordinate(position.latitude)}, {formatCoordinate(position.longitude)}
            </span>
          ) : (
            "Toca el mapa para poner el pin en la casa."
          )}
        </p>
        {position && (
          <Button type="button" variant="outline" onClick={() => onChange(null)}>
            <MapPinOff />
            Quitar ubicación
          </Button>
        )}
      </div>

      <LocationPermissionModal open={isAskOpen} onAllow={allowLocation} onClose={() => setIsAskOpen(false)} />
    </div>
  );
}
