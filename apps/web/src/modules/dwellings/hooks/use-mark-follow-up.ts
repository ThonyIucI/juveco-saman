import { ECensusEventType, type IFollowUpInput } from "@juveco/shared/census-events";
import { toast } from "sonner";

import { useRequest } from "@/common/hooks/use-request";
import { markFollowUpRequest } from "@/modules/dwellings/services/dwelling.service";

/* «3 viviendas marcadas como enviadas». */
const successMessageOf = ({ type, dwellingIds }: IFollowUpInput): string => {
  const count = dwellingIds.length;
  const plural = count === 1 ? "" : "s";
  const state = type === ECensusEventType.SENT ? "enviada" : "atendida";
  return `${count} vivienda${plural} marcada${plural} como ${state}${plural}`;
};

/** Enviadas a la municipalidad o atendidas, una o varias a la vez. */
export const useMarkFollowUp = () => {
  const { loading, handleRequest } = useRequest<{ dwellingIds: string[] }>();

  const handler = (payload: IFollowUpInput) =>
    handleRequest(async () => {
      const marked = await markFollowUpRequest(payload);
      toast.success(successMessageOf(payload));
      return marked;
    });

  return { loading, handler };
};
