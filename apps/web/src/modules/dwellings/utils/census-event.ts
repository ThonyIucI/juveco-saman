import { type INeighborhood, populatedCenterById } from "@juveco/shared/neighborhoods";

/**
 * Los datos del evento de la ficha de empadronamiento: tipo de emergencia, día y hora. No se
 * guardan en la vivienda, porque sus datos sirven para varios eventos (Thony, 2026-12-01): se
 * escriben al sacar el Excel o las fichas. El navegador recuerda lo último escrito, para no
 * repetirlo en cada descarga; si no puede guardarlo, simplemente arranca vacío.
 */
export interface ICensusEvent {
  emergencyType: string;
  /** «AAAA-MM-DD» o "". */
  eventDate: string;
  /** «HH:MM» o "". */
  eventTime: string;
}

export const EMPTY_CENSUS_EVENT: ICensusEvent = { emergencyType: "", eventDate: "", eventTime: "" };

export const CENSUS_EMERGENCY_MAX_LENGTH = 120;

const EVENT_KEY = "juveco:census-event:v1";

export const loadCensusEvent = (): ICensusEvent => {
  try {
    const raw = localStorage.getItem(EVENT_KEY);
    return raw ? { ...EMPTY_CENSUS_EVENT, ...(JSON.parse(raw) as Partial<ICensusEvent>) } : EMPTY_CENSUS_EVENT;
  } catch {
    return EMPTY_CENSUS_EVENT;
  }
};

export const saveCensusEvent = (event: ICensusEvent): void => {
  try {
    localStorage.setItem(EVENT_KEY, JSON.stringify(event));
  } catch {
    /* Sin almacenamiento no se recuerda: no es un error para quien descarga. */
  }
};

/** «2026-12-01» → «01/12/2026»; vacío si no hay fecha. */
export const formatIsoDate = (iso: string | null | undefined): string => {
  if (!iso) {
    return "";
  }
  const [year, month, day] = iso.slice(0, 10).split("-");
  return `${day}/${month}/${year}`;
};

/** «2026-12-01T15:20:00.000Z» → la fecha en Lima, «01/12/2026». */
export const formatLimaDate = (isoDateTime: string): string =>
  new Intl.DateTimeFormat("es-PE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "America/Lima",
  }).format(new Date(isoDateTime));

/** «14:30» → «2:30 p. m.»; vacío si no hay hora. */
export const formatEventTime = (time: string): string => {
  const [hours, minutes] = time.split(":").map(Number);
  if (time === "" || Number.isNaN(hours) || Number.isNaN(minutes)) {
    return "";
  }
  return new Intl.DateTimeFormat("es-PE", { hour: "numeric", minute: "2-digit", hour12: true }).format(
    new Date(2000, 0, 1, hours, minutes),
  );
};

/** El caserío de la ficha: el pueblo, y en Samán también el barrio («Samán, barrio San Rafael»). */
export const placeLabelOf = (neighborhood: INeighborhood): string => {
  if (neighborhood.isWholeCenter) {
    return neighborhood.name;
  }
  const center = populatedCenterById(neighborhood.populatedCenterId);
  return center ? `${center.name}, barrio ${neighborhood.name}` : neighborhood.name;
};
