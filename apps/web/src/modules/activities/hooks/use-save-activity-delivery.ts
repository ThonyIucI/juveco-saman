import type { IActivityDeliveryInput, IActivityDeliveryResource } from "@juveco/shared/activity-deliveries";
import { fullName } from "@juveco/shared/people";
import { toast } from "sonner";

import { useRequest } from "@/common/hooks/use-request";
import {
  createActivityDeliveryRequest,
  updateActivityDeliveryRequest,
} from "@/modules/activities/services/activity-finance.service";

/** Crea una entrega o, si viene `delivery`, la edita. */
export const useSaveActivityDelivery = () => {
  const { loading, handleRequest } = useRequest<IActivityDeliveryResource>();

  const handler = (activityId: string, payload: IActivityDeliveryInput, delivery?: IActivityDeliveryResource) =>
    handleRequest(async () => {
      const saved = delivery
        ? await updateActivityDeliveryRequest(delivery, payload)
        : await createActivityDeliveryRequest(activityId, payload);
      toast.success(`Entrega de ${fullName(saved.deliveredBy)} ${delivery ? "actualizada" : "registrada"}`);
      return saved;
    });

  return { loading, handler };
};
