import {
  type IPopulatedCenter,
  POPULATED_CENTERS,
  type TPopulatedCenterId,
  isKnownPopulatedCenter,
  neighborhoodOf,
} from "@juveco/shared/neighborhoods";
import { useSyncExternalStore } from "react";

/*
  El centro poblado en el que se está trabajando, como la tienda en id-pos (Thony, 2026-11-30):
  se elige en el menú lateral y limita el padrón, el mapa, las solicitudes, Usuarios y el Excel.
  `null` es «Todos». Se recuerda en este navegador; si el almacenamiento falla, arranca en «Todos».
*/
const STORAGE_KEY = "juveco:populated-center";

const readStored = (): TPopulatedCenterId | null => {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored && isKnownPopulatedCenter(stored) ? stored : null;
  } catch {
    return null;
  }
};

let active: TPopulatedCenterId | null = readStored();
const listeners = new Set<() => void>();

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

const getSnapshot = () => active;

/*
  Los pueblos de quien entró, como las tiendas de cada usuario en id-pos (Thony, 2026-12-10):
  `null` es todos. Se fija al entrar (con la sesión); el servidor igual lo hace cumplir.
*/
let allowed: readonly TPopulatedCenterId[] | null = null;

/** Los pueblos que puede elegir quien entró, en el orden de siempre. */
export const allowedPopulatedCenters = (): readonly IPopulatedCenter[] =>
  allowed === null ? POPULATED_CENTERS : POPULATED_CENTERS.filter((center) => allowed!.includes(center.id));

/** Si tiene la opción «Todos»: quien ve todos o tiene más de un pueblo. */
export const canChooseAllPopulatedCenters = (): boolean => allowed === null || allowed.length > 1;

export const setActivePopulatedCenter = (next: TPopulatedCenterId | null): void => {
  active = next;
  try {
    if (next) {
      localStorage.setItem(STORAGE_KEY, next);
    } else {
      localStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    /* Sin almacenamiento, vale solo mientras la página siga abierta. */
  }
  listeners.forEach((listener) => listener());
};

/**
 * Fija los pueblos de quien entró (con su sesión). Si el elegido no es suyo, pasa a «Todos»; con
 * un solo pueblo, queda en ese.
 */
export const setAllowedPopulatedCenters = (ids: readonly string[] | null): void => {
  const known = (ids ?? []).filter(isKnownPopulatedCenter);
  allowed = known.length > 0 ? known : null;
  if (allowed === null) {
    return;
  }
  if (allowed.length === 1) {
    if (active !== allowed[0]) {
      setActivePopulatedCenter(allowed[0]!);
    }
    return;
  }
  if (active !== null && !allowed.includes(active)) {
    setActivePopulatedCenter(null);
  }
};

/** El centro poblado elegido en el menú; `null` es «Todos». */
export const useActivePopulatedCenter = (): TPopulatedCenterId | null =>
  useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

/**
 * Si un barrio cae en el pueblo elegido. Con «Todos», todo cae; sin barrio, solo en «Todos»
 * (una persona sin barrio no es de ningún pueblo en particular).
 */
export const isInPopulatedCenter = (neighborhoodId: string | null, populatedCenterId: TPopulatedCenterId | null) =>
  populatedCenterId === null || neighborhoodOf(neighborhoodId)?.populatedCenterId === populatedCenterId;
