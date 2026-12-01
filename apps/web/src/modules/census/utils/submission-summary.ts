import {
  type ICensusMemberInput,
  type ICensusSubmissionDetailResource,
  familyIndexOf,
  submissionReferenceOf,
} from "@juveco/shared/census-submissions";
import { familyNameOf, familyRelationshipLabels } from "@juveco/shared/families";
import { fullName } from "@juveco/shared/people";
import { genderLabels, userConditionLabels } from "@juveco/shared/user-profiles";

import type { ISummaryCardData } from "@/modules/census/components/summary-card";
import type { ISummaryPerson } from "@/modules/census/components/summary-parts";
import {
  FAMILY_CONTACT_ROLE,
  type ISummaryRecipient,
  SUBMITTER_ROLE,
  ageTextOf,
  dwellingRowsOf,
  phoneText,
  toRecipients,
  withoutRecipients,
} from "@/modules/census/utils/summary-share";

/**
 * Una solicitud por aprobar, para «Compartir resumen» (Thony, 2026-11-30): antes de aprobar se le
 * manda a la familia para que confirme sus datos.
 */

const HEAD_ROLE = "Jefe(a) de hogar";

const roleOf = (member: ICensusMemberInput): string =>
  member.isHead ? HEAD_ROLE : member.relationship ? familyRelationshipLabels[member.relationship] : "Integrante";

const toSummaryPerson = (member: ICensusMemberInput, index: number): ISummaryPerson => {
  const { person } = member;
  const details = person.details;
  return {
    key: String(index),
    name: fullName(person),
    isHead: member.isHead,
    role: roleOf(member),
    gender: details?.gender ? genderLabels[details.gender] : null,
    age: ageTextOf(details?.birthDate ?? null),
    documentNumber: details?.documentNumber ?? null,
    phone: person.phone ? phoneText(person.phone) : null,
    conditions: (details?.conditions ?? []).map((condition) => userConditionLabels[condition]),
  };
};

/* Las familias en orden, cada una con el jefe(a) primero. */
const familiesOf = (members: ICensusMemberInput[]) => {
  const familyIndexes = [...new Set(members.map(familyIndexOf))].sort((first, second) => first - second);
  return familyIndexes.map((familyIndex) => {
    const indexed = members
      .map((member, index) => ({ member, index }))
      .filter(({ member }) => familyIndexOf(member) === familyIndex)
      .sort((first, second) => Number(second.member.isHead) - Number(first.member.isHead));
    return { familyIndex, indexed };
  });
};

export const submissionSummaryOf = (submission: ICensusSubmissionDetailResource): ISummaryCardData => {
  const { payload } = submission;
  const families = familiesOf(payload.members);
  const isGrouped = families.length > 1;
  const { submitterPhone } = submission;
  return {
    /* Con su código, igual que la vivienda: si la familia responde con la imagen, se sabe cuál es. */
    heading: `Solicitud ${submissionReferenceOf(submission.id)} por confirmar`,
    dwellingRows: dwellingRowsOf(payload.dwelling),
    families: families.map(({ familyIndex, indexed }) => ({
      key: String(familyIndex),
      label: isGrouped ? familyNameOf(indexed.find(({ member }) => member.isHead)?.member.person) : null,
      people: indexed.map(({ member, index }) => toSummaryPerson(member, index)),
    })),
    contactRows: [
      {
        key: "submitter",
        label: "Quien llenó",
        value: [submission.submitterName, submitterPhone ? phoneText(submitterPhone) : null].filter(Boolean).join("\n"),
      },
      ...(payload.contact
        ? [
            {
              key: "contact",
              label: "Para avisar al jefe(a)",
              value: `${payload.contact.name}\n${phoneText(payload.contact.phone)}`,
            },
          ]
        : []),
    ],
  };
};

/* El jefe(a) de la primera familia. */
const mainHeadOf = (submission: ICensusSubmissionDetailResource): ICensusMemberInput | undefined =>
  submission.payload.members.find((member) => member.isHead && familyIndexOf(member) === 0);

/** Primero quien llenó la encuesta, luego el jefe(a) de la familia principal y su contacto. */
export const submissionRecipientsOf = (submission: ICensusSubmissionDetailResource): ISummaryRecipient[] => {
  const head = mainHeadOf(submission);
  const { submitterPhone, payload } = submission;
  return toRecipients([
    ...(submitterPhone ? [{ name: submission.submitterName, phone: submitterPhone, role: SUBMITTER_ROLE }] : []),
    ...(head?.person.phone ? [{ name: fullName(head.person), phone: head.person.phone, role: HEAD_ROLE }] : []),
    ...(payload.contact ? [{ ...payload.contact, role: FAMILY_CONTACT_ROLE }] : []),
  ]);
};

/** «Ver más contactos»: los demás integrantes con celular. */
export const submissionOtherRecipientsOf = (
  submission: ICensusSubmissionDetailResource,
  mainRecipients: ISummaryRecipient[],
): ISummaryRecipient[] =>
  withoutRecipients(
    submission.payload.members.flatMap((member) =>
      member.person.phone ? [{ name: fullName(member.person), phone: member.person.phone, role: roleOf(member) }] : [],
    ),
    mainRecipients,
  );
