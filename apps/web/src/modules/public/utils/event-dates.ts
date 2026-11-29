import dayjs from "dayjs";

/** Días que faltan para una fecha «2026-11-28»: 0 es hoy, negativo ya pasó. */
export const daysUntil = (date: string): number => dayjs(date).startOf("day").diff(dayjs().startOf("day"), "day");

/** «Es hoy», «Es mañana», «Faltan 3 días». Solo para fechas que no pasaron. */
export const countdownLabelOf = (days: number): string => {
  if (days === 0) {
    return "Es hoy";
  }
  return days === 1 ? "Es mañana" : `Faltan ${days} días`;
};

/**
 * Orden de los eventos (Thony, 2026-11-29): lo más cercano arriba y lo más lejano abajo; lo que
 * ya pasó, al final (lo más reciente primero).
 */
export const compareByNearest = (first: string, second: string): number => {
  const isFirstPast = daysUntil(first) < 0;
  const isSecondPast = daysUntil(second) < 0;
  if (isFirstPast !== isSecondPast) {
    return isFirstPast ? 1 : -1;
  }
  return isFirstPast ? second.localeCompare(first) : first.localeCompare(second);
};

/** «2026-11-28» → «sábado 28 de noviembre». */
export const formatWeekdayLong = (date: string): string => dayjs(date).format("dddd D [de] MMMM");
