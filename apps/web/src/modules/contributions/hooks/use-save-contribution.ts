import type { IContributionInput, IContributionResource } from "@juveco/shared/contributions";
import { fullName } from "@juveco/shared/people";
import { toast } from "sonner";

import { useRequest } from "@/common/hooks/use-request";
import {
  createContributionRequest,
  updateContributionRequest,
} from "@/modules/contributions/services/contribution.service";

/** Crea un aporte o, si viene `contribution`, lo edita. */
export const useSaveContribution = () => {
  const { loading, handleRequest } = useRequest<IContributionResource>();

  const handler = (projectId: string, payload: IContributionInput, contribution?: IContributionResource) =>
    handleRequest(async () => {
      const saved = contribution
        ? await updateContributionRequest(contribution.id, payload)
        : await createContributionRequest(projectId, payload);
      toast.success(`Aporte de ${fullName(saved.person)} ${contribution ? "actualizado" : "registrado"}`);
      return saved;
    });

  return { loading, handler };
};
