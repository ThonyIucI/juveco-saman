import { useState } from "react";

const read = <TValue>(key: string | null, fallback: TValue): TValue => {
  if (key === null) {
    return fallback;
  }
  try {
    const stored = sessionStorage.getItem(key);
    return stored === null ? fallback : { ...fallback, ...(JSON.parse(stored) as TValue) };
  } catch {
    return fallback;
  }
};

/**
 * Un estado que se recuerda mientras la pestaña siga abierta (`sessionStorage`): salir de la lista
 * y volver no borra los filtros; cerrar la pestaña, sí (Thony, 2026-11-29). Para objetos: lo
 * guardado se mezcla con `fallback`, así un campo nuevo no rompe lo de antes. Sin almacenamiento,
 * vale solo mientras dure la página. Con `key` en `null` es un `useState` común (no se recuerda).
 */
export const useSessionState = <TValue extends object>(key: string | null, fallback: TValue) => {
  const [value, setValue] = useState<TValue>(() => read(key, fallback));

  const update = (next: TValue) => {
    setValue(next);
    if (key === null) {
      return;
    }
    try {
      sessionStorage.setItem(key, JSON.stringify(next));
    } catch {
      /* Sin almacenamiento: no se recuerda, pero el cambio igual se ve. */
    }
  };

  return [value, update] as const;
};
