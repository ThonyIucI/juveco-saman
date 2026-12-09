import type { IActivityDeliveryResource } from "@juveco/shared/activity-deliveries";
import { fullName } from "@juveco/shared/people";
import { toast } from "sonner";

import { useRequest } from "@/common/hooks/use-request";
import { deleteActivityDeliveryRequest } from "@/modules/activities/services/activity-finance.service";

export const useDeleteActivityDelivery = () => {
  const { loading, handleRequest } = useRequest<{ id: string }>();

  const handler = (delivery: IActivityDeliveryResource) =>
    handleRequest(async () => {
      const deleted = await deleteActivityDeliveryRequest(delivery);
      toast.success(`Entrega de ${fullName(delivery.deliveredBy)} eliminada`);
      return deleted;
    });

  return { loading, handler };
};
