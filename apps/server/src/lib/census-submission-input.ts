import {
  CENSUS_MEMBERS_EMPTY_MESSAGE,
  CENSUS_MEMBERS_MAX,
  CENSUS_MEMBERS_TOO_MANY_MESSAGE,
  CENSUS_ONE_HEAD_MESSAGE,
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

/* Una persona de la solicitud: sus datos y su lugar en la familia. */
const censusMemberSchema = z.object({
  person: personSchema,
  isHead: z.boolean(),
  relationship: relationshipSchema,
});

/**
 * Lo que manda el formulario público. Una sola familia por solicitud (casi toda casa tiene una);
 * si hubiera otra, el admin la separa después. Exactamente un jefe: si no marcaron a nadie, el
 * primero lo es.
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
    if (body.members.filter((member) => member.isHead).length > 1) {
      context.addIssue({ code: "custom", path: ["members"], message: CENSUS_ONE_HEAD_MESSAGE });
    }
  })
  .transform((body) => {
    const hasHead = body.members.some((member) => member.isHead);
    return {
      ...body,
      members: body.members.map((member, index) => ({ ...member, isHead: hasHead ? member.isHead : index === 0 })),
    };
  });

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
