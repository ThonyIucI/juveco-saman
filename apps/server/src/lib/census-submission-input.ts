import {
  CENSUS_FAMILIES_MAX,
  CENSUS_FAMILY_INVALID_MESSAGE,
  CENSUS_FAMILY_ONE_HEAD_MESSAGE,
  CENSUS_MEMBERS_EMPTY_MESSAGE,
  CENSUS_MEMBERS_MAX,
  CENSUS_MEMBERS_TOO_MANY_MESSAGE,
  CENSUS_REJECT_REASON_LENGTH_MESSAGE,
  CENSUS_REJECT_REASON_MAX_LENGTH,
  CENSUS_REJECT_REASON_MESSAGE,
  CENSUS_SUBMITTER_NAME_LENGTH_MESSAGE,
  CENSUS_SUBMITTER_NAME_MAX_LENGTH,
  CENSUS_SUBMITTER_NAME_MESSAGE,
  CENSUS_SUBMITTER_PHONE_MESSAGE,
} from "@juveco/shared/census-submissions";
import { z } from "zod";

import { contactSchema, livelihoodSchema, relationshipSchema, submittedDwellingSchema } from "./dwelling-input";
import { personSchema } from "./person-input";
import { phoneSchema } from "./phone-input";

/* Una persona de la solicitud: sus datos, su familia dentro de la casa y su lugar en ella. */
const censusMemberSchema = z.object({
  person: personSchema,
  isHead: z.boolean(),
  relationship: relationshipSchema,
  family: z
    .number(CENSUS_FAMILY_INVALID_MESSAGE)
    .int(CENSUS_FAMILY_INVALID_MESSAGE)
    .min(0, CENSUS_FAMILY_INVALID_MESSAGE)
    .max(CENSUS_FAMILIES_MAX - 1, CENSUS_FAMILY_INVALID_MESSAGE)
    .default(0),
  /* Solo en el jefe(a): los medios de vida de su familia. */
  livelihood: livelihoodSchema.optional(),
});

type TMember = z.infer<typeof censusMemberSchema>;

/*
  Familias numeradas sin huecos y en el orden en que aparecen (0, 1, 2…), y exactamente un jefe
  por familia: si en una no marcaron a nadie, su primera persona lo es.
*/
const normalizeFamilies = (members: TMember[]): TMember[] => {
  const order = [...new Set(members.map((member) => member.family))];
  const renumbered = members.map((member) => ({ ...member, family: order.indexOf(member.family) }));
  return renumbered.map((member, index) => {
    const familyMembers = renumbered.filter((other) => other.family === member.family);
    const hasHead = familyMembers.some((other) => other.isHead);
    const isFirstOfFamily = renumbered.findIndex((other) => other.family === member.family) === index;
    return { ...member, isHead: hasHead ? member.isHead : isFirstOfFamily };
  });
};

/* Las personas de la solicitud: las del formulario público y las que corrige el admin al revisar. */
const censusMembersSchema = z
  .array(censusMemberSchema)
  .min(1, CENSUS_MEMBERS_EMPTY_MESSAGE)
  .max(CENSUS_MEMBERS_MAX, CENSUS_MEMBERS_TOO_MANY_MESSAGE)
  .superRefine((members, context) => {
    const families = new Set(members.map((member) => member.family));
    for (const family of families) {
      const heads = members.filter((member) => member.family === family && member.isHead).length;
      if (heads > 1) {
        context.addIssue({ code: "custom", path: [], message: CENSUS_FAMILY_ONE_HEAD_MESSAGE });
        return;
      }
    }
  })
  .transform(normalizeFamilies);

/**
 * Lo que manda el formulario público. Una casa puede tener varias familias, cada una con su jefe(a)
 * (decisión del backlog: «en una vivienda pueden vivir varias familias»).
 */
export const censusSubmissionSchema = z.object({
  dwelling: submittedDwellingSchema,
  members: censusMembersSchema,
  contact: contactSchema.default(null),
    /* Sin sesión es obligatorio (lo exige la ruta); con sesión no se manda. */
  submitter: z
    .object({
      name: z
        .string(CENSUS_SUBMITTER_NAME_MESSAGE)
        .trim()
        .min(1, CENSUS_SUBMITTER_NAME_MESSAGE)
        .max(CENSUS_SUBMITTER_NAME_MAX_LENGTH, CENSUS_SUBMITTER_NAME_LENGTH_MESSAGE),
      phone: phoneSchema.refine((phone) => phone !== null, CENSUS_SUBMITTER_PHONE_MESSAGE),
    })
    .nullable()
    .default(null),
  captchaToken: z.string().max(4096).optional(),
});

export type TCensusSubmissionBody = z.infer<typeof censusSubmissionSchema>;

/**
 * Las personas corregidas por el admin antes de aprobar (Thony, 2026-12-01: llegó una persona que
 * no vive ahí y faltaba otra). Reemplazan a las de la solicitud; el resto queda como llegó.
 */
export const censusMembersUpdateSchema = z.object({ members: censusMembersSchema });

export type TCensusMembersUpdateBody = z.infer<typeof censusMembersUpdateSchema>;

/** La vivienda corregida por el admin antes de aprobar: barrio, mapa, medidor, paredes, estado y nota. */
export const censusDwellingUpdateSchema = z.object({ dwelling: submittedDwellingSchema });

export type TCensusDwellingUpdateBody = z.infer<typeof censusDwellingUpdateSchema>;

/* Sin cuerpo (o sin decisiones): todas las personas sin DNI coincidente se crean nuevas. */
export const censusApproveSchema = z
  .object({
    mergeUserIds: z.array(z.string().min(1).max(64).nullable()).max(CENSUS_MEMBERS_MAX).default([]),
  })
  .default({ mergeUserIds: [] });

export const censusRejectSchema = z.object({
  reason: z
    .string(CENSUS_REJECT_REASON_MESSAGE)
    .trim()
    .min(1, CENSUS_REJECT_REASON_MESSAGE)
    .max(CENSUS_REJECT_REASON_MAX_LENGTH, CENSUS_REJECT_REASON_LENGTH_MESSAGE),
});
