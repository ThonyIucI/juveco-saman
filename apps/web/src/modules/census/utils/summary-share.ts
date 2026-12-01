import { ageOn, todayInLima } from "@juveco/shared/dates";
import {
  type IDwellingInput,
  dwellingStatusLabels,
  floorMaterialText,
  ownershipText,
  roofMaterialText,
  wallMaterialText,
} from "@juveco/shared/dwellings";
import { neighborhoodOf, populatedCenterOf } from "@juveco/shared/neighborhoods";
import { type IPhone, formatInternationalPhone } from "@juveco/shared/phones";

import { formatShortDate } from "@/common/utils/format-date";
import { ageLabel } from "@/modules/census/components/summary-parts";

/**
 * Lo común de «Compartir resumen» (Thony, 2026-11-30), para una vivienda aprobada y para una
 * solicitud por aprobar: a quién mandarlo, el texto que acompaña a la imagen y las filas de la
 * vivienda.
 */

/** A quién se le puede mandar el resumen. */
export interface ISummaryRecipient {
  /** El número, que no se repite: identifica la opción. */
  key: string;
  name: string;
  phone: IPhone;
  /** Por qué está en la lista («Llenó la encuesta», «Jefe(a) de hogar»…). */
  roles: string[];
}

export interface IRecipientOption {
  name: string;
  phone: IPhone;
  role: string;
}

export const SUBMITTER_ROLE = "Llenó la encuesta";
export const FAMILY_CONTACT_ROLE = "Contacto de la familia";

export const phoneText = (phone: IPhone): string => formatInternationalPhone(phone.countryPrefix, phone.number);

const phoneKey = (phone: IPhone): string => `${phone.countryPrefix}-${phone.number}`;

/** Un mismo número va una vez, con todos sus papeles. */
export const toRecipients = (options: IRecipientOption[]): ISummaryRecipient[] =>
  options.reduce<ISummaryRecipient[]>((recipients, option) => {
    const key = phoneKey(option.phone);
    if (recipients.some((recipient) => recipient.key === key)) {
      return recipients.map((recipient) =>
        recipient.key === key ? { ...recipient, roles: [...recipient.roles, option.role] } : recipient,
      );
    }
    return [...recipients, { key, name: option.name, phone: option.phone, roles: [option.role] }];
  }, []);

/** «Ver más contactos»: los demás números, sin los que ya están en la lista principal. */
export const withoutRecipients = (
  options: IRecipientOption[],
  mainRecipients: ISummaryRecipient[],
): ISummaryRecipient[] => {
  const takenKeys = new Set(mainRecipients.map((recipient) => recipient.key));
  return toRecipients(options).filter((recipient) => !takenKeys.has(recipient.key));
};

const greetingOf = (recipientName: string | null): string => {
  const firstName = recipientName?.trim().split(/\s+/)[0] ?? "";
  return `Hola${firstName ? `, ${firstName}` : ""}.`;
};

/*
  El código va en el mensaje: cuando la familia responde, se sabe de qué vivienda o solicitud
  habla (Thony, 2026-12-01: «me responden, pero luego no sé a qué solicitud pertenece»).
*/

/** Vivienda ya aprobada: la copia, con su código. */
export const approvedMessageOf = (recipientName: string | null, dwellingCode: string): string =>
  [
    `${greetingOf(recipientName)} Esta es una copia de tus datos registrados.`,
    `Código de vivienda: ${dwellingCode}`,
  ].join("\n\n");

interface IConfirmationMessage {
  /** El código corto de la solicitud («S-4F2A9C»): aún no hay código de vivienda. */
  reference: string;
  memberCount: number;
  hasPhotos: boolean;
}

/** Solicitud por aprobar: se pide confirmar cuántos viven y, si no mandaron fotos, las fotos. */
export const confirmationMessageOf = (
  recipientName: string | null,
  { reference, memberCount, hasPhotos }: IConfirmationMessage,
): string => {
  const people = memberCount === 1 ? "1 persona" : `${memberCount} personas`;
  return [
    `${greetingOf(recipientName)} Esta es una copia de los datos registrados en el padrón de viviendas.`,
    `¿Nos confirma si en la vivienda solo viven ${people}?`,
    ...(hasPhotos ? [] : ["También necesitamos fotos de la vivienda que sirvan como evidencia. ¿Nos las puede enviar por aquí?"]),
    `Código de solicitud: ${reference}`,
  ].join("\n\n");
};

/* «12 años (09 may 2014)»; sin fecha, `null`. */
export const ageTextOf = (birthDate: string | null): string | null =>
  birthDate ? ageLabel(ageOn(birthDate, todayInLima()), formatShortDate(birthDate)) : null;

/** Las filas de «Vivienda», iguales a las del resumen de la encuesta. */
export const dwellingRowsOf = (dwelling: IDwellingInput & { neighborhoodId: string }) => {
  const neighborhood = neighborhoodOf(dwelling.neighborhoodId);
  const populatedCenter = populatedCenterOf(dwelling.neighborhoodId);
  const isLocated = dwelling.latitude !== null && dwelling.longitude !== null;
  return [
    { key: "center", label: "Centro poblado", value: populatedCenter?.name ?? neighborhood?.name ?? "—" },
    ...(neighborhood && !neighborhood.isWholeCenter ? [{ key: "barrio", label: "Barrio", value: neighborhood.name }] : []),
    { key: "status", label: "Estado", value: dwellingStatusLabels[dwelling.status] },
    { key: "meter", label: "Medidor", value: dwelling.meterNumber ?? "Sin medidor" },
    /* Las solicitudes de antes de la ficha (2026-12-01) no traen propia, techo, piso ni dirección. */
    { key: "owned", label: "Vivienda propia", value: ownershipText(dwelling.isOwned ?? null) ?? "No indicado" },
    {
      key: "walls",
      label: "Paredes",
      value: wallMaterialText(dwelling.wallMaterial, dwelling.wallMaterialOther) ?? "No indicado",
    },
    {
      key: "roof",
      label: "Techo",
      value: roofMaterialText(dwelling.roofMaterial ?? null, dwelling.roofMaterialOther ?? null) ?? "No indicado",
    },
    {
      key: "floor",
      label: "Piso",
      value: floorMaterialText(dwelling.floorMaterial ?? null, dwelling.floorMaterialOther ?? null) ?? "No indicado",
    },
    ...(dwelling.address ? [{ key: "address", label: "Dirección", value: dwelling.address }] : []),
    { key: "location", label: "Ubicación", value: isLocated ? "Marcada en el mapa" : "Sin marcar" },
    ...(dwelling.note ? [{ key: "note", label: "Nota", value: dwelling.note }] : []),
  ];
};
