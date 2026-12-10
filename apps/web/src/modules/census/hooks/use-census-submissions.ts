import type {
  ECensusSubmissionStatus,
  ICensusMemberInput,
  ICensusSubmissionDetailResource,
  ICensusSubmissionInput,
  ICensusSubmissionResource,
  ICensusSubmissionSheetResource,
} from "@juveco/shared/census-submissions";
import type { ICensusSubmitResult, IPhotoResource } from "@juveco/shared/photos";
import { toast } from "sonner";

import { useRequest } from "@/common/hooks/use-request";
import {
  addCensusSubmissionPhotosRequest,
  approveCensusSubmissionRequest,
  getCensusSubmissionRequest,
  listCensusSubmissionPhotosRequest,
  listCensusSubmissionSheetsRequest,
  listCensusSubmissionsRequest,
  markCensusSubmissionNotifiedRequest,
  rejectCensusSubmissionRequest,
  removeCensusSubmissionPhotoRequest,
  submitCensusRequest,
  updateCensusSubmissionDwellingRequest,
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

/**
 * Las fotos de una solicitud: verlas al revisar y, si está pendiente, agregar o quitar (Thony,
 * 2026-12-01). Misma forma que las de una vivienda, para usar el mismo administrador de fotos.
 */
export const useCensusSubmissionPhotos = () => {
  const list = useRequest<IPhotoResource[]>();
  const write = useRequest<IPhotoResource[]>();

  const handler = (id: string, signal?: AbortSignal) =>
    list.handleRequest(() => listCensusSubmissionPhotosRequest(id, signal));

  const add = async (id: string, photos: Blob[]) => {
    const saved = await write.handleRequest(async () => {
      const result = await addCensusSubmissionPhotosRequest(id, photos);
      toast.success(photos.length === 1 ? "Foto guardada" : `${photos.length} fotos guardadas`);
      return result;
    });
    if (saved) {
      list.setData(() => saved);
    }
    return saved;
  };

  const remove = async (id: string, photoId: string) => {
    const saved = await write.handleRequest(async () => {
      const result = await removeCensusSubmissionPhotoRequest(id, photoId);
      toast.success("Foto eliminada");
      return result;
    });
    if (saved) {
      list.setData(() => saved);
    }
    return saved;
  };

  return { photos: list.data, loading: list.loading, isSaving: write.loading, handler, add, remove };
};

/** Las solicitudes, de la más antigua a la más reciente; las pendientes sin ver primero. */
export const useListCensusSubmissions = () => {
  const request = useRequest<ICensusSubmissionResource[]>();
  const handler = (signal?: AbortSignal) => request.handleRequest(() => listCensusSubmissionsRequest(signal));
  /* Tras cambiarle el estado desde la lista, sin volver a pedirlas todas. */
  const onStatusChange = (id: string, status: ECensusSubmissionStatus) =>
    request.setData((current) =>
      current ? current.map((submission) => (submission.id === id ? { ...submission, status } : submission)) : current,
    );
  return { submissions: request.data, loading: request.loading, handler, onStatusChange };
};

/** Las pendientes y en revisión con todo lo enviado, para sus fichas. */
export const useListCensusSubmissionSheets = () => {
  const request = useRequest<ICensusSubmissionSheetResource[]>();
  const handler = (signal?: AbortSignal) => request.handleRequest(() => listCensusSubmissionSheetsRequest(signal));
  return { submissions: request.data, loading: request.loading, handler };
};

/** Marca que ya se le mandó a la familia el mensaje de confirmación: queda «En revisión». */
export const useMarkCensusSubmissionNotified = () => {
  const { loading, handleRequest } = useRequest<ICensusSubmissionDetailResource>();
  const handler = (id: string) =>
    handleRequest(async () => {
      const result = await markCensusSubmissionNotifiedRequest(id);
      toast.success("Solicitud en revisión: se espera la respuesta de la familia");
      return result;
    });
  return { loading, handler };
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

/** Corrige la vivienda antes de aprobar. Devuelve la solicitud al día. */
export const useUpdateCensusSubmissionDwelling = () => {
  const { loading, handleRequest } = useRequest<ICensusSubmissionDetailResource>();
  const handler = (id: string, dwelling: ICensusSubmissionInput["dwelling"]) =>
    handleRequest(async () => {
      const result = await updateCensusSubmissionDwellingRequest(id, dwelling);
      toast.success("Vivienda corregida");
      return result;
    });
  return { loading, handler };
};
