/**
 * Del mayor al menor por fecha de nacimiento («AAAA-MM-DD»: la más antigua primero). Quien no
 * tiene fecha va al final, en el orden en que venía.
 */
export const compareByAgeDesc = (first: string | null | undefined, second: string | null | undefined): number => {
  if (!first || !second) {
    return Number(!first) - Number(!second);
  }
  return first.localeCompare(second);
};

/**
 * Una copia ordenada: el jefe(a) siempre primero, sin importar su edad; el resto del mayor al menor.
 * No toca la lista original.
 */
export const sortHeadThenAgeDesc = <T>(
  items: readonly T[],
  isHeadOf: (item: T) => boolean,
  birthDateOf: (item: T) => string | null | undefined,
): T[] =>
  [...items].sort(
    (first, second) =>
      Number(isHeadOf(second)) - Number(isHeadOf(first)) || compareByAgeDesc(birthDateOf(first), birthDateOf(second)),
  );
