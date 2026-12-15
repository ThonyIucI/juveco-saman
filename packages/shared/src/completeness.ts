/**
 * Cuánto le falta a una vivienda o a una solicitud (Thony, 2026-12-13): un porcentaje con lo que
 * falta y de quién. Es informativo, no frena la aprobación. Una sola regla para las dos, que el
 * servidor calcula y el panel solo dibuja.
 *
 * Cada dato cuenta lo mismo: la vivienda, cada familia y cada persona suman sus casillas.
 */
import type { IDwellingInput } from "./dwellings";
import { type IPersonName, titleCaseName } from "./people";
import { EDisabilityType, EUserCondition, type IUserProfileInput } from "./user-profiles";

/** Un dato que falta y en quién: personas o familias. Sin nombres, es de la vivienda. */
export interface ICompletenessGap {
  label: string;
  names: string[];
}

export interface ICompleteness {
  /** De 0 a 100, entero hacia abajo. */
  percent: number;
  /** Lo que falta, en el orden de la ficha: vivienda, familias, personas. */
  gaps: ICompletenessGap[];
}

/** Lo que se revisa de una persona. */
export type TCompletenessPerson = IPersonName &
  Pick<
    IUserProfileInput,
    "documentNumber" | "birthDate" | "gender" | "conditions" | "gestationMonths" | "disabilityType" | "disabilityOther" | "chronicIllness"
  >;

export interface ICompletenessFamily {
  /** «Familia Quispe Mamani»: sale en lo que falta solo si en la casa hay más de una. */
  name: string;
  hasHead: boolean;
  hasLivelihood: boolean;
  members: TCompletenessPerson[];
}

export interface ICompletenessInput {
  dwelling: Pick<
    IDwellingInput,
    "latitude" | "longitude" | "address" | "wallMaterial" | "roofMaterial" | "floorMaterial" | "waterSource" | "isOwned"
  > & {
    /** Las solicitudes de antes del campo (2026-12-08) no lo traen. */
    hasElectricity: boolean | undefined;
  };
  hasPhotos: boolean;
  /**
   * De la vivienda, no de cada familia (Thony, 2026-12-14): viven en la misma casa y contactar a uno
   * es contactar a todos. Algún integrante con celular, algún contacto alternativo o el celular de
   * quien llenó la ficha.
   */
  hasContact: boolean;
  families: ICompletenessFamily[];
}

interface ICheck {
  label: string;
  name: string | null;
  isDone: boolean;
}

const hasText = (value: string | null | undefined): boolean => Boolean(value?.trim());

/* Las solicitudes viejas no traen los campos que se sumaron después: ni `null`, ni nada. */
const isKnown = (value: unknown): boolean => value !== null && value !== undefined;

/* Gestante con sus meses, discapacidad con su tipo (y cuál, si es «Otra») y la enfermedad crónica escrita. */
const isConditionDetailed = (person: TCompletenessPerson): boolean => {
  const has = (condition: EUserCondition) => person.conditions.includes(condition);
  if (has(EUserCondition.PREGNANT) && !person.gestationMonths) {
    return false;
  }
  if (
    has(EUserCondition.DISABILITY) &&
    (!person.disabilityType || (person.disabilityType === EDisabilityType.OTHER && !hasText(person.disabilityOther)))
  ) {
    return false;
  }
  return !(has(EUserCondition.CHRONIC_ILLNESS) && !hasText(person.chronicIllness));
};

/* Solo las condiciones que llevan detalle cuentan esa casilla: la de puérpera no tiene. */
const CONDITIONS_WITH_DETAIL: readonly EUserCondition[] = [
  EUserCondition.PREGNANT,
  EUserCondition.DISABILITY,
  EUserCondition.CHRONIC_ILLNESS,
];

const dwellingChecks = ({ dwelling, hasPhotos, hasContact, families }: ICompletenessInput): ICheck[] =>
  [
    { label: "Ubicación en el mapa", isDone: isKnown(dwelling.latitude) && isKnown(dwelling.longitude) },
    { label: "Dirección o referencia", isDone: hasText(dwelling.address) },
    {
      label: "Material de paredes, techo y piso",
      isDone: Boolean(dwelling.wallMaterial && dwelling.roofMaterial && dwelling.floorMaterial),
    },
    { label: "De dónde sacan el agua", isDone: isKnown(dwelling.waterSource) },
    { label: "Si tiene luz propia", isDone: isKnown(dwelling.hasElectricity) },
    { label: "Si la vivienda es propia", isDone: isKnown(dwelling.isOwned) },
    { label: "Al menos una foto", isDone: hasPhotos },
    { label: "Al menos una familia", isDone: families.length > 0 },
    { label: "Celular o contacto", isDone: hasContact },
  ].map((check) => ({ ...check, name: null }));

const familyChecks = (family: ICompletenessFamily, name: string | null): ICheck[] => [
  { label: "Jefe(a) de hogar", name, isDone: family.hasHead },
  { label: "Medios de vida", name, isDone: family.hasLivelihood },
];

/*
  Solo los nombres, sin apellidos (Thony, 2026-12-13): dentro de una casa casi nunca se repiten y
  los apellidos ocupan espacio. Con mayúscula inicial, no todo en mayúsculas como el DNI.
*/
const personChecks = (person: TCompletenessPerson): ICheck[] => {
  const name = titleCaseName(person.firstName);
  const checks: ICheck[] = [
    { label: "DNI", name, isDone: hasText(person.documentNumber) },
    { label: "Fecha de nacimiento", name, isDone: isKnown(person.birthDate) },
    { label: "Género", name, isDone: isKnown(person.gender) },
  ];
  const needsDetail = person.conditions.some((condition) => CONDITIONS_WITH_DETAIL.includes(condition));
  return needsDetail
    ? [...checks, { label: "Detalle de la condición", name, isDone: isConditionDetailed(person) }]
    : checks;
};

/* Las casillas que faltan, juntas por dato y en el orden en que aparecen. */
const gapsOf = (checks: ICheck[]): ICompletenessGap[] =>
  checks
    .filter((check) => !check.isDone)
    .reduce<ICompletenessGap[]>((gaps, check) => {
      const names = check.name ? [check.name] : [];
      const existing = gaps.find((gap) => gap.label === check.label);
      return existing
        ? gaps.map((gap) => (gap === existing ? { ...gap, names: [...gap.names, ...names] } : gap))
        : [...gaps, { label: check.label, names }];
    }, []);

/** El avance de una vivienda o solicitud y lo que le falta. */
export const completenessOf = (input: ICompletenessInput): ICompleteness => {
  const hasSeveralFamilies = input.families.length > 1;
  const checks = [
    ...dwellingChecks(input),
    ...input.families.flatMap((family) => familyChecks(family, hasSeveralFamilies ? family.name : null)),
    ...input.families.flatMap((family) => family.members.flatMap(personChecks)),
  ];
  const doneCount = checks.filter((check) => check.isDone).length;
  return {
    /* Hacia abajo: 100 solo cuando no falta nada. */
    percent: Math.floor((doneCount / checks.length) * 100),
    gaps: gapsOf(checks),
  };
};
