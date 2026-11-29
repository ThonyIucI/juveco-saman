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

import { contactSchema, relationshipSchema, submittedDwellingSchema } from "./dwelling-input";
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

/**
 * Lo que manda el formulario público. Una casa puede tener varias familias, cada una con su jefe(a)
 * (decisión del backlog: «en una vivienda pueden vivir varias familias»).
 */
export const censusSubmissionSchema = z
  .object({
    dwelling: submittedDwellingSchema,
    members: z
      .array(censusMemberSchema)
      .min(1, CENSUS_MEMBERS_EMPTY_MESSAGE)
      .max(CENSUS_MEMBERS_MAX, CENSUS_MEMBERS_TOO_MANY_MESSAGE),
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
  })
  .superRefine((body, context) => {
    const families = new Set(body.members.map((member) => member.family));
    for (const family of families) {
      const heads = body.members.filter((member) => member.family === family && member.isHead).length;
      if (heads > 1) {
        context.addIssue({ code: "custom", path: ["members"], message: CENSUS_FAMILY_ONE_HEAD_MESSAGE });
        return;
      }
    }
  })
  .transform((body) => ({ ...body, members: normalizeFamilies(body.members) }));

export type TCensusSubmissionBody = z.infer<typeof censusSubmissionSchema>;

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
