import type { ICensusMemberInput } from "@juveco/shared/census-submissions";
import type { EFamilyRelationship } from "@juveco/shared/families";

import { EMPTY_PHONE, buildDetailsDefaults, toDetailsPayload, toPersonPayload } from "@/common/utils/person-form";
import {
  DEFAULT_RELATIONSHIP,
  EMPTY_MEMBER_PERSON,
  type TMemberPersonValues,
  livelihoodOf,
} from "@/modules/dwellings/utils/member-form";

/**
 * Una persona de la solicitud ↔ el formulario de persona del censo. Lo usan el formulario público
 * (al enviar) y la revisión, donde el admin corrige a alguien antes de aprobar (Thony, 2026-12-01).
 */

/** Del formulario a como se guarda en la solicitud. La persona vive en el barrio de la vivienda. */
export const toCensusMember = (values: TMemberPersonValues, family: number, neighborhoodId: string): ICensusMemberInput => ({
  person: {
    ...toPersonPayload(values),
    neighborhoodId,
    details: toDetailsPayload(values),
  },
  isHead: values.isHead,
  relationship: values.isHead ? undefined : (values.relationship as EFamilyRelationship),
  family,
  livelihood: livelihoodOf(values),
});

/** De la solicitud al formulario, para corregirla. */
export const toMemberPersonValues = (member: ICensusMemberInput): TMemberPersonValues => {
  const { person } = member;
  return {
    ...EMPTY_MEMBER_PERSON,
    firstName: person.firstName,
    paternalLastName: person.paternalLastName ?? "",
    maternalLastName: person.maternalLastName ?? "",
    neighborhoodId: person.neighborhoodId ?? "",
    phone: person.phone ?? EMPTY_PHONE,
    whatsappUsername: person.whatsappUsername ?? "",
    note: person.note ?? "",
    ...buildDetailsDefaults(person.details ?? undefined),
    isHead: member.isHead,
    relationship: member.relationship ?? DEFAULT_RELATIONSHIP,
    livelihoods: member.livelihood?.livelihoods ?? [],
    activityType: member.livelihood?.activityType ?? "",
  };
};
