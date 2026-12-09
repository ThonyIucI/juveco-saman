import type { IUserResource } from "@juveco/shared/users";
import { fullName } from "@juveco/shared/people";
import { DEFAULT_COUNTRY, DEFAULT_COUNTRY_PREFIX, type IPhone, onlyDigits, parseFullPhone } from "@juveco/shared/phones";

import type { IPersonInitialValues } from "@/common/utils/person-form";

/**
 * Busca por nombres y apellidos, barrio, número (con o sin espacios), usuario (con o sin «@»)
 * y nota. `term` ya viene sin espacios en los bordes y en minúsculas. Lo usan el listado de
 * Usuarios y el buscador de personas (`UserSearch`).
 */
export const matchesUserSearch = (user: IUserResource, term: string): boolean => {
  const digits = term.replace(/\D/g, "");
  const username = term.replace(/^@/, "");
  const phone = user.phone ? `${user.phone.countryPrefix}${user.phone.number}` : "";
  return (
    fullName(user).toLowerCase().includes(term) ||
    (user.neighborhood?.name.toLowerCase().includes(term) ?? false) ||
    (user.note?.toLowerCase().includes(term) ?? false) ||
    (username.length > 0 && (user.whatsappUsername?.toLowerCase().includes(username) ?? false)) ||
    (digits.length > 0 && phone.includes(digits))
  );
};

/** Los nombres más cortos no sirven para buscar a alguien repetido. */
export const MIN_PERSON_NAME_LENGTH_FOR_MATCH = 2;

/** Si lo escrito es un DNI completo (8 dígitos): la lista cargada no lo trae, se pregunta al servidor. */
export const looksLikeDocumentNumber = (term: string): boolean => /^\d{8}$/.test(term.trim());

/** Si lo escrito parece un número (para llenar el número al crear desde el buscador). */
export const looksLikePhone = (term: string): boolean => /^\+?[\d\s-]{6,}$/.test(term.trim());

/* «+51 987 654 321» se separa en prefijo y número, como al pegarlo en el campo. */
const phoneOfTyped = (typed: string): IPhone => {
  const parsed = parseFullPhone(typed, DEFAULT_COUNTRY);
  return parsed
    ? { countryPrefix: parsed.countryPrefix, number: parsed.number }
    : { countryPrefix: DEFAULT_COUNTRY_PREFIX, number: onlyDigits(typed) };
};

/**
 * Lo escrito en un buscador, como datos de la persona nueva: el DNI, el número o el nombre.
 * Ocho dígitos es un DNI: se pregunta antes que el teléfono, que también son dígitos.
 */
export const personValuesOfTyped = (term: string): IPersonInitialValues => {
  const typed = term.trim();
  if (looksLikeDocumentNumber(typed)) {
    return { documentNumber: typed };
  }
  return looksLikePhone(typed) ? { phone: phoneOfTyped(typed) } : { firstName: typed };
};
