import { EFamilyRelationship, type IFamilyMemberResource } from "@juveco/shared/families";

export const isHeadMember = (member: IFamilyMemberResource): boolean =>
  member.relationship === EFamilyRelationship.HEAD;
