import { Button } from "@juveco/ui/components/button";
import { Skeleton } from "@juveco/ui/components/skeleton";
import { cn } from "@juveco/ui/lib/utils";
import { DWELLING_COORDINATE_DECIMALS } from "@juveco/shared/dwellings";
import { LocateFixed, MapPinOff, TriangleAlert } from "lucide-react";
import { Suspense, lazy, useEffect, useState } from "react";

import { type ICoordinates, LOCATION_PROBLEM_MESSAGES, useCurrentPosition } from "@/common/hooks/use-current-position";

import type { IFlyTarget, TMapLayer } from "./dwelling-location-map";
import LocationPermissionModal from "./location-permission-modal";

/* Leaflet y su CSS viajan en un chunk aparte: solo se bajan al llegar a este paso. */
const DwellingLocationMap = lazy(() => import("./dwelling-location-map"));

const LAYER_OPTIONS: readonly { value: TMapLayer; label: string }[] = [
  /* Calles primero: sus mosaicos pesan menos y cargan más rápido que el satélite. */
  { value: "streets", label: "Calles" },
  { value: "satellite", label: "Satélite" },
];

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

interface IDwellingLocationStepProps {
  position: ICoordinates | null;
  onChange: (position: ICoordinates | null) => void;
  /**
   * Al entrar al paso sin pin, pide la ubicación del celular de una vez (formulario público:
   * la gente espera que el mapa ya muestre dónde está y solo mover el pin).
   */
  shouldLocateOnMount?: boolean;
}

/**
 * Paso «Ubicación»: mapa satelital (o de calles) con un pin que se mueve tocando o arrastrando.
 * Las coordenadas salen del pin; «Usar mi ubicación» lo lleva al GPS del celular.
 */
export default function DwellingLocationStep({ position, onChange, shouldLocateOnMount = false }: IDwellingLocationStepProps) {
  const CurrentPosition = useCurrentPosition();
  const [layer, setLayer] = useState<TMapLayer>("streets");
  const [flyTarget, setFlyTarget] = useState<IFlyTarget | null>(null);
  const [isAskOpen, setIsAskOpen] = useState(false);

  /*
    Si el permiso aún no se decidió, primero la explicación propia y recién al aceptarla el aviso
    del navegador. Ya permitido (o bloqueado, que trae sus pasos para desbloquearlo), va directo.
  */
  const locateMe = async () => {
    if (CurrentPosition.loading) {
      return;
    }
    const state = await geolocationPermissionOf();
    if (state === "granted" || state === "denied") {
      await locate();
      return;
    }
    setIsAskOpen(true);
  };

  const allowLocation = () => {
    setIsAskOpen(false);
    void locate();
  };

  const locate = async () => {
    const found = await CurrentPosition.handler();
    if (found) {
      onChange(found);
      setFlyTarget((previous) => ({ ...found, id: (previous?.id ?? 0) + 1 }));
    }
  };

  useEffect(() => {
    if (shouldLocateOnMount && !position) {
      void locateMe();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button type="button" variant="outline" onClick={locateMe}>
          <LocateFixed className={cn(CurrentPosition.loading && "animate-pulse motion-reduce:animate-none")} />
          {CurrentPosition.loading ? "Buscando tu ubicación…" : shouldLocateOnMount ? "Ubicarme" : "Usar mi ubicación"}
        </Button>

        <div role="group" aria-label="Tipo de mapa" className="inline-flex gap-0.5 rounded-lg bg-muted p-0.5">
          {LAYER_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={layer === option.value}
              onClick={() => setLayer(option.value)}
              className={cn(
                "h-9 rounded-md px-3 text-sm font-medium text-muted-foreground transition-colors outline-none focus-visible:ring-4 focus-visible:ring-ring/30",
                layer === option.value && "bg-card text-foreground shadow-sm",
              )}
            >
              {option.label}
            </button>
          ))}
        </div>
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
        <DwellingLocationMap position={position} layer={layer} flyTarget={flyTarget} onChange={onChange} />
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
