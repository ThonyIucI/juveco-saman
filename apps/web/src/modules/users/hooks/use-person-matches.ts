import { type IPhone, phoneError } from "@juveco/shared/phones";
import type { IPersonMatchResource } from "@juveco/shared/user-profiles";
import { useEffect, useState } from "react";

import { useFindPersonMatches } from "@/modules/users/hooks/use-find-person-matches";
import type { TPersonMatchQuery } from "@/modules/users/services/user.service";
import { MIN_PERSON_NAME_LENGTH_FOR_MATCH } from "@/modules/users/utils/user-search";

/* Se espera a que deje de escribir antes de preguntarle al servidor. */
const MATCH_DEBOUNCE_MS = 400;

interface IPersonMatchesParams {
  /** Lo escrito en el campo; solo se busca si ya son los 8 dígitos. */
  documentNumber: string;
  /** El celular; solo se busca si ya es un número válido para su país. */
  phone: IPhone;
  firstName: string;
  paternalLastName: string;
  maternalLastName: string;
  /** «AAAA-MM-DD», o `null` si todavía no hay una fecha completa y válida. */
  birthDateIso: string | null;
  /** Al editar, la misma persona no cuenta como repetida. */
  exceptId?: string;
}

const DOCUMENT_NUMBER_PATTERN = /^\d{8}$/;

/*
  Una búsqueda con espera: se cancela si cambia lo escrito antes de que responda. `key` es la
  búsqueda en texto, para no volver a pedir lo mismo en cada render.
*/
const useDebouncedMatches = (query: TPersonMatchQuery | null, key: string) => {
  const Find = useFindPersonMatches();
  const [matches, setMatches] = useState<IPersonMatchResource[]>([]);
  /* La búsqueda cuya respuesta ya llegó: mientras no sea la actual, se está buscando. */
  const [resolvedKey, setResolvedKey] = useState<string | null>(null);

  useEffect(() => {
    if (!query) {
      setMatches([]);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      const found = await Find.handler(query, controller.signal);
      if (controller.signal.aborted) {
        return;
      }
      /* Si falló, no se traba el formulario: el servidor igual revisa al guardar. */
      setMatches(found ?? []);
      setResolvedKey(key);
    }, MATCH_DEBOUNCE_MS);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return { matches, isChecking: query !== null && resolvedKey !== key };
};

/**
 * Avisa de alguien repetido mientras se escribe el formulario de una persona:
 * - `documentMatch`: ya existe alguien con ese DNI (bloquea el guardado);
 * - `phoneMatch`: ya existe alguien con ese celular (bloquea: el número no se repite);
 * - `nameMatches`: hay quien tiene los mismos nombres y apellido paterno (y no otro materno, otra
 *   fecha de nacimiento ni otro DNI): solo avisa, puede ser otra persona con el mismo nombre.
 */
export const usePersonMatches = ({
  documentNumber,
  phone,
  firstName,
  paternalLastName,
  maternalLastName,
  birthDateIso,
  exceptId,
}: IPersonMatchesParams) => {
  const trimmedDocument = documentNumber.trim();
  const isDocumentComplete = DOCUMENT_NUMBER_PATTERN.test(trimmedDocument);
  const documentQuery = isDocumentComplete ? { documentNumber: trimmedDocument, exceptId } : null;

  const phoneNumber = phone.number.trim();
  const isPhoneComplete = phoneNumber !== "" && phoneError(phone.countryPrefix, phoneNumber) === null;
  const phoneQuery = isPhoneComplete ? { countryPrefix: phone.countryPrefix, phone: phoneNumber, exceptId } : null;

  const trimmedFirstName = firstName.trim();
  const trimmedPaternal = paternalLastName.trim();
  const canMatchByName = trimmedFirstName.length >= MIN_PERSON_NAME_LENGTH_FOR_MATCH && trimmedPaternal !== "";
  const nameQuery = canMatchByName
    ? {
        firstName: trimmedFirstName,
        paternalLastName: trimmedPaternal,
        maternalLastName: maternalLastName.trim(),
        birthDate: birthDateIso ?? "",
        exceptId,
      }
    : null;

  const byDocument = useDebouncedMatches(documentQuery, JSON.stringify(documentQuery));
  const byPhone = useDebouncedMatches(phoneQuery, JSON.stringify(phoneQuery));
  const byName = useDebouncedMatches(nameQuery, JSON.stringify(nameQuery));
  const nameCandidates = byName.matches;

  const documentMatch = isDocumentComplete ? (byDocument.matches[0] ?? null) : null;
  const phoneMatch = isPhoneComplete ? (byPhone.matches[0] ?? null) : null;
  /* Mientras alguna búsqueda no respondió, no se guarda: podría chocar con alguien ya registrado. */
  const isChecking = byDocument.isChecking || byPhone.isChecking || byName.isChecking;
  /*
    Con el DNI completo, quien tiene DNI ya se resolvió por ahí: es el mismo (sale como DNI
    repetido) u otro distinto. Tampoco se repite quien ya salió por el celular.
  */
  const nameMatches = canMatchByName
    ? nameCandidates.filter(
        (match) => !(isDocumentComplete && match.documentNumber) && match.id !== phoneMatch?.id,
      )
    : [];

  return { documentMatch, phoneMatch, nameMatches, isChecking };
};
