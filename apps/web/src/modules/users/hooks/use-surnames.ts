import { useEffect, useState } from "react";

import { listSurnamesRequest } from "@/modules/users/services/surname.service";

/*
  Una sola petición por visita, compartida por todos los campos de apellido (paterno, materno, cada
  integrante). Si falla, se vuelve a intentar la próxima vez que se abra un campo: sin sugerencias,
  el campo sigue sirviendo para escribir.
*/
let surnamesPromise: Promise<string[]> | null = null;

const loadSurnames = (): Promise<string[]> => {
  surnamesPromise ??= listSurnamesRequest().catch(() => {
    surnamesPromise = null;
    return [];
  });
  return surnamesPromise;
};

/* Los guardados en esta visita: se sugieren aunque el servidor todavía no los devuelva (caché). */
const addedSurnames = new Set<string>();

/** Para que un apellido recién guardado se sugiera enseguida en el siguiente formulario. */
export const rememberSurnames = (...surnames: (string | null | undefined)[]) => {
  surnames.forEach((surname) => {
    const trimmed = surname?.trim().toUpperCase();
    if (trimmed) {
      addedSurnames.add(trimmed);
    }
  });
};

/** Los apellidos que ya existen, para sugerirlos al escribir uno. Vacío mientras llegan. */
export const useSurnames = (): string[] => {
  const [surnames, setSurnames] = useState<string[]>([]);

  useEffect(() => {
    let isActive = true;
    void loadSurnames().then((loaded) => {
      if (isActive) {
        setSurnames([...new Set([...loaded, ...addedSurnames])]);
      }
    });
    return () => {
      isActive = false;
    };
  }, []);

  return surnames;
};
