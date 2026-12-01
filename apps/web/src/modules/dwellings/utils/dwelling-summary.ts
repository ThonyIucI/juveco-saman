import type { IDwellingDetailResource } from "@juveco/shared/dwellings";
import {
  EFamilyRelationship,
  type IFamilyMemberResource,
  familyNameOf,
  familyRelationshipLabels,
} from "@juveco/shared/families";
import { fullName } from "@juveco/shared/people";
import { genderLabels, userConditionLabels } from "@juveco/shared/user-profiles";

import type { ISummaryCardData } from "@/modules/census/components/summary-card";
import type { ISummaryPerson } from "@/modules/census/components/summary-parts";
import {
  FAMILY_CONTACT_ROLE,
  type IRecipientOption,
  type ISummaryRecipient,
  SUBMITTER_ROLE,
  ageTextOf,
  dwellingRowsOf,
  phoneText,
  toRecipients,
  withoutRecipients,
} from "@/modules/census/utils/summary-share";
import { headOf } from "@/modules/dwellings/utils/member-form";

/** Una vivienda aprobada, para «Compartir resumen». */

const toSummaryPerson = (member: IFamilyMemberResource): ISummaryPerson => ({
  key: member.id,
  name: fullName(member),
  isHead: member.relationship === EFamilyRelationship.HEAD,
  role: familyRelationshipLabels[member.relationship],
  gender: member.gender ? genderLabels[member.gender] : null,
  age: ageTextOf(member.birthDate),
  documentNumber: member.documentNumber,
  phone: member.phone ? phoneText(member.phone) : null,
  conditions: member.conditions.map((condition) => userConditionLabels[condition]),
});

export const dwellingSummaryOf = (dwelling: IDwellingDetailResource): ISummaryCardData => {
  const isGrouped = dwelling.families.length > 1;
  const { submitter } = dwelling;
  return {
    heading: `Vivienda ${dwelling.code}`,
    dwellingRows: dwellingRowsOf({ ...dwelling, neighborhoodId: dwelling.neighborhood.id }),
    families: dwelling.families.map((family) => ({
      key: family.id,
      label: isGrouped ? familyNameOf(headOf(family)) : null,
      people: family.members.map(toSummaryPerson),
    })),
    contactRows: [
      ...(submitter
        ? [
            {
              key: "submitter",
              label: "Quien llenó",
              value: [submitter.name, submitter.phone ? phoneText(submitter.phone) : null].filter(Boolean).join("\n"),
            },
          ]
        : []),
      ...dwelling.families.flatMap((family) =>
        family.contact
          ? [
              {
                key: family.id,
                label: isGrouped ? `Para avisar (${familyNameOf(headOf(family))})` : "Para avisar al jefe(a)",
                value: `${family.contact.name}\n${phoneText(family.contact.phone)}`,
              },
            ]
          : [],
      ),
    ],
  };
};

/**
 * Primero quien llenó la encuesta (hay jefes cuyo número no tiene WhatsApp), luego el jefe(a) de
 * la familia principal (la primera registrada) y su contacto.
 */
export const dwellingRecipientsOf = (dwelling: IDwellingDetailResource): ISummaryRecipient[] => {
  const mainFamily = dwelling.families[0] ?? null;
  const head = headOf(mainFamily);
  const { submitter } = dwelling;
  return toRecipients([
    ...(submitter?.phone ? [{ name: submitter.name, phone: submitter.phone, role: SUBMITTER_ROLE }] : []),
    ...(head?.phone ? [{ name: fullName(head), phone: head.phone, role: familyRelationshipLabels[head.relationship] }] : []),
    ...(mainFamily?.contact ? [{ ...mainFamily.contact, role: FAMILY_CONTACT_ROLE }] : []),
  ]);
};

/** «Ver más contactos»: los demás integrantes con celular y los contactos de las otras familias. */
export const dwellingOtherRecipientsOf = (
  dwelling: IDwellingDetailResource,
  mainRecipients: ISummaryRecipient[],
): ISummaryRecipient[] => {
  const options: IRecipientOption[] = dwelling.families.flatMap((family) => [
    ...family.members.flatMap((member) =>
      member.phone ? [{ name: fullName(member), phone: member.phone, role: familyRelationshipLabels[member.relationship] }] : [],
    ),
    ...(family.contact ? [{ ...family.contact, role: FAMILY_CONTACT_ROLE }] : []),
  ]);
  return withoutRecipients(options, mainRecipients);
};
