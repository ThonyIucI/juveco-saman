import {
  type ICensusMemberInput,
  type ICensusSubmissionSheetResource,
  familyIndexOf,
  submissionReferenceOf,
} from "@juveco/shared/census-submissions";
import { ageOn } from "@juveco/shared/dates";
import {
  EFamilyRelationship,
  EMPTY_FAMILY_LIVELIHOOD,
  type IFamilyMemberResource,
  type IFamilyResource,
  relationshipRankOf,
} from "@juveco/shared/families";
import { type INeighborhood, neighborhoodOf } from "@juveco/shared/neighborhoods";
import { fullName } from "@juveco/shared/people";

import type { ICensusSheetContact, TCensusSheetDwelling } from "@/modules/dwellings/components/census-sheet";

/** Una ficha de solicitud: una familia de la solicitud, con lo que la ficha necesita. */
export interface ISubmissionSheet {
  key: string;
  submissionId: string;
  hasPhotos: boolean;
  dwelling: TCensusSheetDwelling;
  familyCount: number;
  family: IFamilyResource;
  familyIndex: number;
  contact: ICensusSheetContact | null;
}

/* Sin parentesco anotado (no debería pasar fuera del jefe), el más genérico. */
const FALLBACK_RELATIONSHIP = EFamilyRelationship.OTHER_RELATIVE;

/* La persona como la devuelve una familia registrada: lo que no trae la solicitud va vacío. */
const toMemberResource = (
  member: ICensusMemberInput,
  id: string,
  neighborhood: INeighborhood,
  today: string,
): IFamilyMemberResource => {
  const { person } = member;
  const details = person.details;
  const birthDate = details?.birthDate ?? null;
  return {
    id,
    userId: id,
    firstName: person.firstName,
    paternalLastName: person.paternalLastName ?? null,
    maternalLastName: person.maternalLastName ?? null,
    relationship: member.isHead ? EFamilyRelationship.HEAD : (member.relationship ?? FALLBACK_RELATIONSHIP),
    neighborhood,
    phone: person.phone ?? null,
    documentNumber: details?.documentNumber ?? null,
    gender: details?.gender ?? null,
    birthDate,
    age: birthDate ? ageOn(birthDate, today) : null,
    conditions: details?.conditions ?? [],
    personalDamage: details?.personalDamage ?? null,
    gestationMonths: details?.gestationMonths ?? null,
    disabilityType: details?.disabilityType ?? null,
    disabilityOther: details?.disabilityOther ?? null,
    chronicIllness: details?.chronicIllness ?? null,
    conditionNote: details?.conditionNote ?? null,
  };
};

/*
  El número de la familia (Thony, 2026-12-09 y 2026-12-14): el celular de su jefe(a); si no tiene,
  el contacto que dejaron; si tampoco, el del primer integrante con celular, por jerarquía; luego
  alguien con celular de otra familia de la casa (contactar a uno es contactar a todos); y al
  final, el de quien llenó el formulario. Igual que en el Excel de viviendas.
*/
const contactOf = (
  submission: ICensusSubmissionSheetResource,
  members: ICensusMemberInput[],
  familyIndex: number,
): ICensusSheetContact | null => {
  const head = members.find((member) => member.isHead);
  if (head?.person.phone) {
    return { name: fullName(head.person), phone: head.person.phone };
  }
  if (familyIndex === 0 && submission.payload.contact) {
    return submission.payload.contact;
  }
  const withPhone = members.find((member) => member.person.phone);
  if (withPhone?.person.phone) {
    return { name: fullName(withPhone.person), phone: withPhone.person.phone };
  }
  /* El contacto alternativo del formulario es de la casa: también sirve a las otras familias. */
  if (submission.payload.contact) {
    return submission.payload.contact;
  }
  const housemate = submission.payload.members.find((member) => member.person.phone);
  if (housemate?.person.phone) {
    return { name: fullName(housemate.person), phone: housemate.person.phone };
  }
  return submission.submitterPhone ? { name: submission.submitterName, phone: submission.submitterPhone } : null;
};

/* El puesto de una persona de la solicitud: el jefe(a) primero y luego por parentesco. */
const rankOf = (member: ICensusMemberInput): number =>
  relationshipRankOf(member.isHead ? EFamilyRelationship.HEAD : member.relationship);

/**
 * Las fichas de una solicitud, una por familia, con el código de la solicitud («S-4F2A9C») en
 * lugar del de vivienda, que aún no tiene. Un barrio desconocido no da fichas (no debería pasar).
 */
export const submissionSheetsOf = (submission: ICensusSubmissionSheetResource, today: string): ISubmissionSheet[] => {
  const { payload } = submission;
  const neighborhood = neighborhoodOf(payload.dwelling.neighborhoodId);
  if (!neighborhood) {
    return [];
  }
  const dwelling: TCensusSheetDwelling = {
    ...payload.dwelling,
    /* Las solicitudes de antes no traen «luz propia»: con medidor, la tienen. */
    hasElectricity: payload.dwelling.hasElectricity ?? payload.dwelling.meterNumber !== null,
    code: submissionReferenceOf(submission.id),
    neighborhood,
    /* Cuántas son se sabe al pedirlas; mientras, un solo esqueleto. */
    photoCount: submission.hasPhotos ? 1 : 0,
  };
  const familyIndexes = [...new Set(payload.members.map(familyIndexOf))].sort((first, second) => first - second);

  return familyIndexes.map((familyIndex, position) => {
    const indexed = payload.members
      .map((member, index) => ({ member, index }))
      .filter(({ member }) => familyIndexOf(member) === familyIndex);
    /* El jefe(a) primero y luego por jerarquía, como en las familias registradas (orden estable). */
    const ordered = [...indexed].sort((first, second) => rankOf(first.member) - rankOf(second.member));
    const head = ordered[0]?.member.isHead ? ordered[0].member : undefined;
    const livelihood = head?.livelihood ?? EMPTY_FAMILY_LIVELIHOOD;
    const familyId = `${submission.id}-${familyIndex}`;
    return {
      key: familyId,
      submissionId: submission.id,
      hasPhotos: submission.hasPhotos,
      dwelling,
      familyCount: familyIndexes.length,
      family: {
        id: familyId,
        dwellingId: submission.id,
        createdAt: submission.createdAt,
        contact: position === 0 ? payload.contact : null,
        livelihoods: livelihood.livelihoods,
        activityType: livelihood.activityType ?? null,
        members: ordered.map(({ member, index }) =>
          toMemberResource(member, `${submission.id}-m${index}`, neighborhood, today),
        ),
      },
      familyIndex: position,
      contact: contactOf(
        submission,
        ordered.map(({ member }) => member),
        position,
      ),
    };
  });
};
