import type { IContributionResource } from "@juveco/shared/contributions";
import { fullName } from "@juveco/shared/people";
import { toast } from "sonner";

import { useRequest } from "@/common/hooks/use-request";
import { deleteContributionRequest } from "@/modules/contributions/services/contribution.service";

export const useDeleteContribution = () => {
  const { loading, handleRequest } = useRequest<{ id: string }>();

  const handler = (contribution: IContributionResource) =>
    handleRequest(async () => {
      const deleted = await deleteContributionRequest(contribution.id);
      toast.success(`Aporte de ${fullName(contribution.person)} eliminado`);
      return deleted;
    });

  return { loading, handler };
};
