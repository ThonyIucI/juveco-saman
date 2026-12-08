import {
  DEFAULT_DWELLING_STATUS,
  EDwellingStatus,
  type EFloorMaterial,
  type ERoofMaterial,
  type EWallMaterial,
  type EWaterSource,
  isDwellingStatus,
} from "@juveco/shared/dwellings";
import type { IPhone } from "@juveco/shared/phones";

import type { ICoordinates } from "@/common/hooks/use-current-position";
import { EMPTY_PHONE } from "@/common/utils/person-form";
import type { TOwnership } from "@/modules/dwellings/utils/dwelling-options";
import { EMPTY_MEMBER_PERSON, type TMemberPersonValues } from "@/modules/dwellings/utils/member-form";

/**
 * El avance del formulario público vive en `localStorage`: si se recarga la página o se va la
 * señal, se sigue donde se quedó. Se borra al enviar. El contacto de quien llena va aparte y no
 * se borra: un voluntario que censa casa por casa no lo escribe en cada vivienda.
 */

const DRAFT_KEY = "juveco:census-draft:v1";
const SUBMITTER_KEY = "juveco:census-submitter:v1";

export interface IPersonDraft {
  key: string;
  values: TMemberPersonValues;
  /** Su familia dentro de la casa: 0 la primera. `isHead` es jefe(a) de esta familia. */
  family: number;
}

/** Las familias de la casa, en orden, con sus personas (la primera aunque esté vacía). */
export const familiesOf = (people: IPersonDraft[]): { family: number; people: IPersonDraft[] }[] => {
  const indexes = [...new Set([0, ...people.map((person) => person.family)])].sort((first, second) => first - second);
  return indexes.map((family) => ({ family, people: people.filter((person) => person.family === family) }));
};

/** «Familia Pérez Ruiz» con los apellidos del jefe(a); sin ellos, «Familia 2». */
export const familyLabelOf = (familyPeople: IPersonDraft[], position: number): string => {
  const head = familyPeople.find((person) => person.values.isHead) ?? familyPeople[0];
  const lastNames = head ? [head.values.paternalLastName, head.values.maternalLastName].filter(Boolean).join(" ") : "";
  return lastNames ? `Familia ${lastNames}` : `Familia ${position + 1}`;
};

export interface IDwellingDraft {
  neighborhoodId: string;
  meterNumber: string;
  /** «No tiene luz propia» marcado = `false`. */
  hasElectricity: boolean;
  waterSource: EWaterSource | "";
  waterSourceOther: string;
  status: EDwellingStatus;
  wallMaterial: EWallMaterial | "";
  wallMaterialOther: string;
  roofMaterial: ERoofMaterial | "";
  roofMaterialOther: string;
  floorMaterial: EFloorMaterial | "";
  floorMaterialOther: string;
  ownership: TOwnership;
  address: string;
  position: ICoordinates | null;
  note: string;
}

export interface ICensusDraft {
  /** 0 = elegir barrio; 1… = los pasos del stepper. */
  step: number;
  dwelling: IDwellingDraft;
  people: IPersonDraft[];
  contactName: string;
  contactPhone: IPhone;
}

export interface ISubmitterDraft {
  name: string;
  phone: IPhone;
}

export const EMPTY_DWELLING: IDwellingDraft = {
  neighborhoodId: "",
  meterNumber: "",
  hasElectricity: true,
  waterSource: "",
  waterSourceOther: "",
  status: DEFAULT_DWELLING_STATUS,
  wallMaterial: "",
  wallMaterialOther: "",
  roofMaterial: "",
  roofMaterialOther: "",
  floorMaterial: "",
  floorMaterialOther: "",
  ownership: "",
  address: "",
  position: null,
  note: "",
};

export const EMPTY_DRAFT: ICensusDraft = {
  step: 0,
  dwelling: EMPTY_DWELLING,
  people: [],
  contactName: "",
  contactPhone: EMPTY_PHONE,
};

export const EMPTY_SUBMITTER: ISubmitterDraft = { name: "", phone: EMPTY_PHONE };

/* Lectura tolerante: modo privado, almacenamiento lleno o un JSON roto no rompen la página. */
const read = <T>(key: string): Partial<T> | null => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as Partial<T>) : null;
  } catch {
    return null;
  }
};

const write = (key: string, value: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* Sin almacenamiento, el formulario sigue funcionando: solo no se recupera al recargar. */
  }
};

export const loadDraft = (): ICensusDraft | null => {
  const saved = read<ICensusDraft>(DRAFT_KEY);
  if (!saved) {
    return null;
  }
  const dwelling = { ...EMPTY_DWELLING, ...saved.dwelling };
  return {
    ...EMPTY_DRAFT,
    ...saved,
    /* «Muy afectada» ya no existe (2026-12-01): un borrador viejo con ella pasa a «Afectada». */
    dwelling: { ...dwelling, status: isDwellingStatus(dwelling.status) ? dwelling.status : EDwellingStatus.AFFECTED },
    /*
      Los borradores de antes de las familias no traen `family`: van a la primera. Los de antes de
      la ficha (2026-12-01) no traen los campos nuevos de la persona: van vacíos.
    */
    people: Array.isArray(saved.people)
      ? saved.people.map((person) => ({
          ...person,
          values: { ...EMPTY_MEMBER_PERSON, ...person.values },
          family: person.family ?? 0,
        }))
      : [],
  };
};

export const saveDraft = (draft: ICensusDraft) => write(DRAFT_KEY, draft);

export const clearDraft = () => {
  try {
    localStorage.removeItem(DRAFT_KEY);
  } catch {
    /* Nada que limpiar. */
  }
};

/** Hay algo que valga la pena recuperar (no solo el formulario en blanco). */
export const hasProgress = (draft: ICensusDraft): boolean =>
  draft.dwelling.neighborhoodId !== "" || draft.people.length > 0;

export const loadSubmitter = (): ISubmitterDraft => ({ ...EMPTY_SUBMITTER, ...read<ISubmitterDraft>(SUBMITTER_KEY) });

export const saveSubmitter = (submitter: ISubmitterDraft) => write(SUBMITTER_KEY, submitter);
