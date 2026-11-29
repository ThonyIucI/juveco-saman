import { DEFAULT_DWELLING_STATUS, type EDwellingStatus, type EWallMaterial } from "@juveco/shared/dwellings";
import type { IPhone } from "@juveco/shared/phones";

import type { ICoordinates } from "@/common/hooks/use-current-position";
import { EMPTY_PHONE } from "@/common/utils/person-form";
import type { TMemberPersonValues } from "@/modules/dwellings/utils/member-form";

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
}

export interface IDwellingDraft {
  neighborhoodId: string;
  meterNumber: string;
  status: EDwellingStatus;
  wallMaterial: EWallMaterial | "";
  wallMaterialOther: string;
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
  status: DEFAULT_DWELLING_STATUS,
  wallMaterial: "",
  wallMaterialOther: "",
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
  return {
    ...EMPTY_DRAFT,
    ...saved,
    dwelling: { ...EMPTY_DWELLING, ...saved.dwelling },
    people: Array.isArray(saved.people) ? saved.people : [],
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
