import { useState } from "react";

const read = (key: string, fallback: boolean): boolean => {
  try {
    const stored = localStorage.getItem(key);
    return stored === null ? fallback : stored === "true";
  } catch {
    return fallback;
  }
};

/**
 * Un sí/no que se recuerda en este navegador (p. ej. la vista compacta). Sin almacenamiento
 * (ventana privada), vale solo mientras dure la página.
 */
export const useStoredBoolean = (key: string, fallback: boolean) => {
  const [value, setValue] = useState(() => read(key, fallback));

  const toggle = () => {
    const next = !value;
    setValue(next);
    try {
      localStorage.setItem(key, String(next));
    } catch {
      /* Sin almacenamiento: no se recuerda, pero el cambio igual se ve. */
    }
  };

  return { value, toggle };
};
