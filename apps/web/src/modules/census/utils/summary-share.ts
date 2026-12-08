import { type ICensusMemberInput, familyIndexOf } from "@juveco/shared/census-submissions";
import { ageOn, todayInLima } from "@juveco/shared/dates";
import {
  type IDwellingInput,
  dwellingStatusLabels,
  floorMaterialText,
  ownershipText,
  roofMaterialText,
  wallMaterialText,
  waterSourceText,
} from "@juveco/shared/dwellings";
import { neighborhoodOf, populatedCenterOf } from "@juveco/shared/neighborhoods";
import { fullName } from "@juveco/shared/people";
import { EDisabilityType, EUserCondition, type IUserProfileInput } from "@juveco/shared/user-profiles";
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
  members: ICensusMemberInput[];
  dwelling: IDwellingInput;
  hasPhotos: boolean;
}

/** «a», «a y b», «a, b y c». */
const joinWithAnd = (items: string[]): string =>
  items.length <= 1 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} y ${items[items.length - 1]}`;

/* Los apellidos que faltan: los dos juntos o el que falte. */
const lastNamesMissingOf = (person: ICensusMemberInput["person"]): string[] => {
  if (!person.paternalLastName && !person.maternalLastName) {
    return ["sus apellidos"];
  }
  return [
    ...(person.paternalLastName ? [] : ["su apellido paterno"]),
    ...(person.maternalLastName ? [] : ["su apellido materno"]),
  ];
};

/*
  El dato de cada condición que marcó y no se escribió (las solicitudes de antes de que fuera
  obligatorio pueden no traerlo).
*/
const conditionMissingOf = (details: IUserProfileInput): string[] => {
  const has = (condition: EUserCondition) => details.conditions.includes(condition);
  const isOtherWithoutText = details.disabilityType === EDisabilityType.OTHER && !details.disabilityOther;
  return [
    ...(has(EUserCondition.PREGNANT) && !details.gestationMonths ? ["cuántos meses de gestación tiene"] : []),
    ...(has(EUserCondition.DISABILITY) && (!details.disabilityType || isOtherWithoutText)
      ? ["qué tipo de discapacidad tiene"]
      : []),
    ...(has(EUserCondition.CHRONIC_ILLNESS) && !details.chronicIllness ? ["qué enfermedad crónica tiene"] : []),
  ];
};

/* Todo lo que le falta a una persona, en una sola línea, dicho como se le pide a la familia. */
const memberMissingOf = (member: ICensusMemberInput): string | null => {
  const { person } = member;
  const details = person.details;
  const items = [
    ...lastNamesMissingOf(person),
    ...(details?.documentNumber ? [] : ["su número de DNI"]),
    ...(details?.birthDate ? [] : ["su fecha de nacimiento"]),
    ...(details?.gender ? [] : ["si es hombre o mujer"]),
    ...(member.isHead || member.relationship ? [] : ["qué relación tiene con el jefe(a) de hogar"]),
    ...(details ? conditionMissingOf(details) : []),
  ];
  return items.length > 0 ? `${fullName(person)}: ${joinWithAnd(items)}.` : null;
};

/* De qué vive cada familia: falta si no marcaron medios de vida o no dijeron a qué se dedican. */
const livelihoodMissingOf = (members: ICensusMemberInput[]): string[] => {
  const heads = members.filter((member) => member.isHead);
  const hasSeveralFamilies = new Set(members.map(familyIndexOf)).size > 1;
  return heads
    .filter((head) => !head.livelihood?.livelihoods.length || !head.livelihood.activityType)
    .map((head) => {
      const family = hasSeveralFamilies ? ` de la familia de ${fullName(head.person)}` : " de la familia";
      return `¿Cuál es el sustento económico${family}? ¿A qué se dedican? (por ejemplo: venta de abarrotes, cultivo de arroz, mototaxi)`;
    });
};

/* Lo que falta de la vivienda. Las solicitudes de antes de la ficha (2026-12-01) no traen estos datos. */
const dwellingMissingOf = (dwelling: IDwellingInput, hasPhotos: boolean): string[] => {
  const materials = [
    ...(dwelling.wallMaterial == null ? ["las paredes"] : []),
    ...(dwelling.roofMaterial == null ? ["el techo"] : []),
    ...(dwelling.floorMaterial == null ? ["el piso"] : []),
  ];
  const isLocated = dwelling.latitude != null && dwelling.longitude != null;
  return [
    ...(dwelling.address?.trim() ? [] : ["La dirección de la vivienda (calle y número, o una referencia para llegar)."]),
    ...(dwelling.isOwned == null ? ["¿La vivienda es propia?"] : []),
    ...(materials.length > 0 ? [`¿De qué material son ${joinWithAnd(materials)} de la vivienda?`] : []),
    ...(dwelling.waterSource == null ? ["¿De dónde sacan el agua? (red de la JASS, EPS Grau, cisterna, pozo…)"] : []),
    ...(isLocated ? [] : ["La ubicación de la vivienda (puede enviarla por aquí desde WhatsApp)."]),
    ...(hasPhotos ? [] : ["Fotos de la vivienda que sirvan como evidencia."]),
  ];
};

/**
 * Solicitud por aprobar: se pide confirmar si viven solo esas personas y, de una vez, todo lo que
 * falta en una lista, para no escribirlo a mano (Thony, 2026-12-08).
 */
export const confirmationMessageOf = (
  recipientName: string | null,
  { reference, members, dwelling, hasPhotos }: IConfirmationMessage,
): string => {
  const headcountQuestion =
    members.length === 1
      ? "¿Nos confirma si en la vivienda vive una sola persona o falta alguien?"
      : `¿Nos confirma si en la vivienda viven solo estas ${members.length} personas o falta alguien?`;
  const missing = [
    ...members.map(memberMissingOf).filter((item): item is string => item !== null),
    ...livelihoodMissingOf(members),
    ...dwellingMissingOf(dwelling, hasPhotos),
  ];
  return [
    `${greetingOf(recipientName)} Esta es una copia de los datos registrados en el padrón de viviendas.`,
    `${headcountQuestion} Si falta alguien, envíenos su nombre completo, número de DNI, fecha de nacimiento y qué relación tiene con el jefe(a) de hogar.`,
    ...(missing.length > 0
      ? [`Para completar el registro, también nos falta:\n${missing.map((item) => `• ${item}`).join("\n")}`]
      : []),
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
    /* Las solicitudes de antes del campo (2026-12-08) no lo traen: cuentan con luz. */
    {
      key: "meter",
      label: "Medidor",
      value: dwelling.hasElectricity === false ? "No tiene luz propia" : (dwelling.meterNumber ?? "Sin medidor"),
    },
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
    {
      key: "water",
      label: "Agua",
      value: waterSourceText(dwelling.waterSource ?? null, dwelling.waterSourceOther ?? null) ?? "No indicado",
    },
    ...(dwelling.address ? [{ key: "address", label: "Dirección", value: dwelling.address }] : []),
    { key: "location", label: "Ubicación", value: isLocated ? "Marcada en el mapa" : "Sin marcar" },
    ...(dwelling.note ? [{ key: "note", label: "Nota", value: dwelling.note }] : []),
  ];
};
