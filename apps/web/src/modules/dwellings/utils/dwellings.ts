import type { IDwellingResource } from "@juveco/shared/dwellings";

const pluralize = (count: number, singular: string, plural: string) =>
  `${count} ${count === 1 ? singular : plural}`;

/** «2 familias · 7 personas». */
export const dwellingCountsLabel = (dwelling: Pick<IDwellingResource, "familyCount" | "memberCount">): string =>
  `${pluralize(dwelling.familyCount, "familia", "familias")} · ${pluralize(dwelling.memberCount, "persona", "personas")}`;

/** «5 personas». */
export const memberCountLabel = (memberCount: number): string => pluralize(memberCount, "persona", "personas");

/** «2 familias». */
export const familyCountLabel = (familyCount: number): string => pluralize(familyCount, "familia", "familias");

/**
 * Los jefes en una línea (Thony, 2026-11-30): uno solo, con su nombre completo; varios, cada uno
 * con primer nombre y primer apellido para que entren. Sin familias, un texto que lo dice.
 */
export const headNamesLabel = (dwelling: Pick<IDwellingResource, "headNames" | "headShortNames">): string => {
  if (dwelling.headNames.length === 0) {
    return "Sin familias";
  }
  return dwelling.headNames.length === 1 ? dwelling.headNames[0] : dwelling.headShortNames.join(", ");
};

/** «12 años», «1 año», «Menos de 1 año»; `null` si no se sabe. */
export const ageLabel = (age: number | null): string | null => {
  if (age === null) {
    return null;
  }
  return age < 1 ? "Menos de 1 año" : pluralize(age, "año", "años");
};
