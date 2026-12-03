import { useStore } from "@tanstack/react-form";
import { useEffect } from "react";

import type { TPersonFormApi } from "@/modules/users/components/person-fields";
import { type TDocumentLookupRequest, useDocumentLookup } from "@/modules/users/hooks/use-document-lookup";

/*
  La fecha de nacimiento no se llena: la consulta la devuelve errada (llegaba la de hoy) y
  quedaba como cierta (Thony, 2026-11-30). Se escribe a mano.
*/
const NAME_FIELDS = ["firstName", "paternalLastName", "maternalLastName"] as const;

interface IDocumentAutofillOptions {
  /** Falso con la modal cerrada o si el DNI ya es de alguien registrado: no consulta. */
  isEnabled: boolean;
  /**
   * El DNI con que se abrió el formulario («» al crear). Solo se consulta si se escribe otro: al
   * corregir a alguien, abrir y cerrar no llena nada. `null` mientras sus datos no cargan.
   */
  originalDocumentNumber: string | null;
  lookup?: TDocumentLookupRequest;
}

/**
 * Autocompletar con el DNI (RENIEC vía id-pos) en cualquier formulario con los campos de
 * `personFormSchema`: al escribir un DNI distinto del que tenía, llena nombres, apellidos y género
 * con lo que devuelve el servicio, reemplazando lo anterior: con otro DNI es otra persona
 * (Thony, 2026-12-03). El género solo si el servicio lo trae.
 */
export const useDocumentAutofill = (
  form: TPersonFormApi,
  { isEnabled, originalDocumentNumber, lookup }: IDocumentAutofillOptions,
) => {
  const documentNumber = useStore(form.store, (state) => state.values.documentNumber as string);
  const isChanged = originalDocumentNumber !== null && documentNumber.trim() !== originalDocumentNumber.trim();
  const { result, isLooking } = useDocumentLookup(documentNumber, isEnabled && isChanged, lookup);

  useEffect(() => {
    if (!result) {
      return;
    }
    for (const name of NAME_FIELDS) {
      form.setFieldValue(name, result[name]);
    }
    if (result.gender) {
      form.setFieldValue("gender", result.gender);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result]);

  return { isLooking, isFilled: result !== null };
};
