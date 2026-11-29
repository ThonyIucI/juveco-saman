import { useState } from "react";

const GEOLOCATION_TIMEOUT_MS = 15_000;
/* Con 6 decimales la precisión es de unos 10 cm: de sobra, y el número queda corto. */
const COORDINATE_DECIMALS = 6;

export interface ICoordinates {
  latitude: number;
  longitude: number;
}

/**
 * Por qué no se pudo ubicar:
 * - `insecure`: la página no es https (p. ej. el celular entrando por la IP de la red en dev).
 *   El navegador ni pregunta: la ubicación solo existe en páginas seguras.
 * - `denied`: el permiso está bloqueado. Una vez bloqueado, el navegador **no deja volver a
 *   preguntar** desde la página: hay que activarlo a mano en el candado de la barra.
 */
export type TLocationProblem = "unsupported" | "insecure" | "denied" | "unavailable" | "timeout";

export const LOCATION_PROBLEM_MESSAGES: Record<TLocationProblem, string> = {
  unsupported: "Este aparato no permite saber la ubicación. Pon el pin a mano en el mapa.",
  insecure: "La ubicación automática solo funciona en la página segura (https). Pon el pin a mano en el mapa.",
  denied:
    "El navegador tiene bloqueada la ubicación para esta página. Toca el candado (o los ajustes) junto a la dirección, en «Permisos» → «Ubicación» elige «Permitir» y vuelve a tocar «Ubicarme». También puedes poner el pin a mano.",
  unavailable: "No pudimos saber dónde estás. Prueba afuera o pon el pin a mano.",
  timeout: "La ubicación tardó demasiado. Toca «Ubicarme» otra vez.",
};

const PROBLEM_BY_CODE: Record<number, TLocationProblem> = { 1: "denied", 2: "unavailable", 3: "timeout" };

const roundCoordinate = (value: number) => Number(value.toFixed(COORDINATE_DECIMALS));

/**
 * La ubicación del aparato (GPS del celular). `handler` devuelve las coordenadas, o `null` si no
 * se pudo; en ese caso `problem` dice por qué, para mostrarlo junto al mapa (no en un toast que se
 * va: el de «bloqueado» trae pasos que hay que poder leer).
 *
 * Si el permiso todavía no se decidió, `getCurrentPosition` es lo que hace que el navegador
 * pregunte. Si ya está bloqueado, se dice cómo desbloquearlo: la página no puede volver a preguntar.
 */
export const useCurrentPosition = () => {
  const [loading, setLoading] = useState(false);
  const [problem, setProblem] = useState<TLocationProblem | null>(null);

  const fail = (found: TLocationProblem) => {
    setProblem(found);
    return null;
  };

  const handler = async (): Promise<ICoordinates | null> => {
    if (!window.isSecureContext) {
      return fail("insecure");
    }
    if (!("geolocation" in navigator)) {
      return fail("unsupported");
    }
    setProblem(null);
    setLoading(true);
    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          setLoading(false);
          resolve({
            latitude: roundCoordinate(position.coords.latitude),
            longitude: roundCoordinate(position.coords.longitude),
          });
        },
        (error) => {
          setLoading(false);
          resolve(fail(PROBLEM_BY_CODE[error.code] ?? "unavailable"));
        },
        { enableHighAccuracy: true, timeout: GEOLOCATION_TIMEOUT_MS },
      );
    });
  };

  return { loading, problem, handler };
};
