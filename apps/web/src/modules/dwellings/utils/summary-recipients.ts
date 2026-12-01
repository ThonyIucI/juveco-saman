import type { IDwellingDetailResource } from "@juveco/shared/dwellings";
import { type IFamilyResource, familyRelationshipLabels } from "@juveco/shared/families";
import { fullName } from "@juveco/shared/people";
import type { IPhone } from "@juveco/shared/phones";

import { headOf } from "@/modules/dwellings/utils/member-form";

/** A quién se le puede mandar el resumen: quien llenó la encuesta, el jefe(a) o el contacto. */
export interface ISummaryRecipient {
  /** El número, que no se repite: identifica la opción. */
  key: string;
  name: string;
  phone: IPhone;
  /** Por qué está en la lista («Llenó la encuesta», «Jefe(a) de hogar»…). */
  roles: string[];
}

interface IRecipientOption {
  name: string;
  phone: IPhone;
  role: string;
}

const phoneKey = (phone: IPhone): string => `${phone.countryPrefix}-${phone.number}`;

/* Un mismo número va una vez, con todos sus papeles. */
const toRecipients = (options: IRecipientOption[]): ISummaryRecipient[] =>
  options.reduce<ISummaryRecipient[]>((recipients, option) => {
    const key = phoneKey(option.phone);
    if (recipients.some((recipient) => recipient.key === key)) {
      return recipients.map((recipient) =>
        recipient.key === key ? { ...recipient, roles: [...recipient.roles, option.role] } : recipient,
      );
    }
    return [...recipients, { key, name: option.name, phone: option.phone, roles: [option.role] }];
  }, []);

/** La familia principal: la primera que se registró. */
const mainFamilyOf = (dwelling: IDwellingDetailResource): IFamilyResource | null => dwelling.families[0] ?? null;

/**
 * Primero quien llenó la encuesta (hay jefes cuyo número no tiene WhatsApp, Thony 2026-11-30),
 * luego el jefe(a) de la familia principal y su contacto.
 */
export const summaryRecipientsOf = (dwelling: IDwellingDetailResource): ISummaryRecipient[] => {
  const mainFamily = mainFamilyOf(dwelling);
  const head = headOf(mainFamily);
  const options: IRecipientOption[] = [
    ...(dwelling.submitter?.phone
      ? [{ name: dwelling.submitter.name, phone: dwelling.submitter.phone, role: "Llenó la encuesta" }]
      : []),
    ...(head?.phone ? [{ name: fullName(head), phone: head.phone, role: familyRelationshipLabels[head.relationship] }] : []),
    ...(mainFamily?.contact ? [{ ...mainFamily.contact, role: "Contacto de la familia" }] : []),
  ];

  return toRecipients(options);
};

/**
 * «Ver más contactos» (Thony, 2026-11-30): por si el número de la lista principal no funciona, el
 * resto de integrantes con celular y los contactos de las otras familias. Sin los que ya están.
 */
export const otherRecipientsOf = (
  dwelling: IDwellingDetailResource,
  mainRecipients: ISummaryRecipient[],
): ISummaryRecipient[] => {
  const takenKeys = new Set(mainRecipients.map((recipient) => recipient.key));
  const options: IRecipientOption[] = dwelling.families.flatMap((family) => [
    ...family.members.flatMap((member) =>
      member.phone ? [{ name: fullName(member), phone: member.phone, role: familyRelationshipLabels[member.relationship] }] : [],
    ),
    ...(family.contact ? [{ ...family.contact, role: "Contacto de la familia" }] : []),
  ]);
  return toRecipients(options).filter((recipient) => !takenKeys.has(recipient.key));
};

/**
 * El texto que acompaña a la imagen (Thony, 2026-11-30): el saludo, confirmar cuántos viven y,
 * solo si la vivienda no tiene fotos, pedirlas.
 */
export const summaryMessageOf = (recipientName: string | null, memberCount: number, hasPhotos: boolean): string => {
  const firstName = recipientName?.trim().split(/\s+/)[0] ?? "";
  const people = memberCount === 1 ? "1 persona" : `${memberCount} personas`;
  return [
    `Hola${firstName ? `, ${firstName}` : ""}. Esta es una copia de los datos registrados en el padrón de viviendas.`,
    `¿Nos confirma si en la vivienda solo viven ${people}?`,
    ...(hasPhotos ? [] : ["También necesitamos fotos de la vivienda que sirvan como evidencia. ¿Nos las puede enviar por aquí?"]),
  ].join("\n\n");
};
