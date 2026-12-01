import type {
  ICensusMemberInput,
  ICensusSubmissionDetailResource,
  ICensusSubmissionInput,
  ICensusSubmissionResource,
} from "@juveco/shared/census-submissions";
import type { ICensusSubmitResult, IPhotoResource } from "@juveco/shared/photos";
import { toast } from "sonner";

import { useRequest } from "@/common/hooks/use-request";
import {
  approveCensusSubmissionRequest,
  getCensusSubmissionRequest,
  listCensusSubmissionPhotosRequest,
  listCensusSubmissionsRequest,
  rejectCensusSubmissionRequest,
  submitCensusRequest,
  updateCensusSubmissionMembersRequest,
} from "@/modules/census/services/census.service";

/** Envía el formulario público, con sus fotos. Si las fotos fallan, la solicitud igual queda y se avisa. */
export const useSubmitCensus = () => {
  const { loading, handleRequest } = useRequest<ICensusSubmitResult>();
  const handler = (payload: ICensusSubmissionInput, photos: Blob[]) =>
    handleRequest(async () => {
      const result = await submitCensusRequest(payload, photos);
      if (result.isPhotosFailed) {
        toast.warning("El registro se envió, pero las fotos no se pudieron guardar.");
      }
      return result;
    });
  return { loading, handler };
};

/** Las fotos de una solicitud, para verlas al revisar. */
export const useCensusSubmissionPhotos = () => {
  const request = useRequest<IPhotoResource[]>();
  const handler = (id: string, signal?: AbortSignal) =>
    request.handleRequest(() => listCensusSubmissionPhotosRequest(id, signal));
  return { photos: request.data, loading: request.loading, handler };
};

/** Las solicitudes, pendientes primero. */
export const useListCensusSubmissions = () => {
  const request = useRequest<ICensusSubmissionResource[]>();
  const handler = (signal?: AbortSignal) => request.handleRequest(() => listCensusSubmissionsRequest(signal));
  return { submissions: request.data, loading: request.loading, handler };
};

/** Una solicitud con lo enviado y quién ya está registrado por su DNI. */
export const useGetCensusSubmission = () => {
  const request = useRequest<ICensusSubmissionDetailResource>();
  const handler = (id: string, signal?: AbortSignal) =>
    request.handleRequest(() => getCensusSubmissionRequest(id, signal));
  const onReplace = (detail: ICensusSubmissionDetailResource) => request.setData(() => detail);
  return { submission: request.data, loading: request.loading, handler, onReplace };
};

/**
 * Aprueba: crea la vivienda, las personas y la familia. `mergeUserIds`, por persona: a quién
 * completar en vez de crear. Devuelve el id de la vivienda.
 */
export const useApproveCensusSubmission = () => {
  const { loading, handleRequest } = useRequest<{ dwellingId: string }>();
  const handler = (id: string, mergeUserIds: (string | null)[]) =>
    handleRequest(async () => {
      const result = await approveCensusSubmissionRequest(id, { mergeUserIds });
      toast.success("Solicitud aprobada: la vivienda ya está en el censo");
      return result;
    });
  return { loading, handler };
};

export const useRejectCensusSubmission = () => {
  const { loading, handleRequest } = useRequest<ICensusSubmissionDetailResource>();
  const handler = (id: string, reason: string) =>
    handleRequest(async () => {
      const result = await rejectCensusSubmissionRequest(id, { reason });
      toast.success("Solicitud rechazada");
      return result;
    });
  return { loading, handler };
};

/** Corrige, quita o agrega personas antes de aprobar. Devuelve la solicitud con sus coincidencias nuevas. */
export const useUpdateCensusSubmissionMembers = () => {
  const { loading, handleRequest } = useRequest<ICensusSubmissionDetailResource>();
  const handler = (id: string, members: ICensusMemberInput[], successMessage: string) =>
    handleRequest(async () => {
      const result = await updateCensusSubmissionMembersRequest(id, members);
      toast.success(successMessage);
      return result;
    });
  return { loading, handler };
};
