import type {
  ICensusApproveInput,
  ICensusMemberInput,
  ICensusRejectInput,
  ICensusSubmissionDetailResource,
  ICensusSubmissionInput,
  ICensusSubmissionResource,
  ICensusSubmissionSheetResource,
  ICensusSubmitterLookup,
} from "@juveco/shared/census-submissions";
import type { IPhone } from "@juveco/shared/phones";
import { type ICensusSubmitResult, type IPhotoResource, PAYLOAD_FIELD, PHOTOS_FIELD } from "@juveco/shared/photos";
import type { IDocumentLookupResource } from "@juveco/shared/user-profiles";

import { apiRequest, apiUrl } from "@/lib/api";

const SUBMISSIONS_PATH = "/census-submissions";
const submissionPath = (id: string) => `${SUBMISSIONS_PATH}/${id}`;

const PUBLIC_PATH = "/public/census-submissions";

/**
 * Formulario público: sin sesión (si la hay, el servidor la usa como autor). Con fotos va como
 * `multipart/form-data`: el JSON en `payload` y las fotos (ya comprimidas) en `photos`.
 */
export const submitCensusRequest = (payload: ICensusSubmissionInput, photos: Blob[]) => {
  if (photos.length === 0) {
    return apiRequest<ICensusSubmitResult>(PUBLIC_PATH, { method: "POST", body: payload });
  }
  const body = new FormData();
  body.append(PAYLOAD_FIELD, JSON.stringify(payload));
  photos.forEach((photo, index) => body.append(PHOTOS_FIELD, photo, `foto-${index + 1}.jpg`));
  return apiRequest<ICensusSubmitResult>(PUBLIC_PATH, { method: "POST", body });
};

/** Las fotos de una solicitud (vacío si no mandaron). */
export const listCensusSubmissionPhotosRequest = (id: string, signal?: AbortSignal) =>
  apiRequest<IPhotoResource[]>(`${submissionPath(id)}/photos`, { signal });

/** Sube fotos ya comprimidas a una solicitud pendiente; devuelve todas. */
export const addCensusSubmissionPhotosRequest = (id: string, photos: Blob[]) => {
  const body = new FormData();
  photos.forEach((photo, index) => body.append(PHOTOS_FIELD, photo, `foto-${index + 1}.jpg`));
  return apiRequest<IPhotoResource[]>(`${submissionPath(id)}/photos`, { method: "POST", body });
};

/** La manda a la papelera de Drive; devuelve las que quedan. */
export const removeCensusSubmissionPhotoRequest = (id: string, photoId: string) =>
  apiRequest<IPhotoResource[]>(`${submissionPath(id)}/photos/${photoId}`, { method: "DELETE" });

/** La imagen, servida por la API. */
export const censusSubmissionPhotoUrl = (id: string, photoId: string) => apiUrl(`${submissionPath(id)}/photos/${photoId}`);

/** Autocompletar por DNI en el formulario público (con límite por conexión). */
export const publicLookupDocumentRequest = (documentNumber: string, signal?: AbortSignal) =>
  apiRequest<IDocumentLookupResource | null>(
    `${PUBLIC_PATH}/document-lookup?${new URLSearchParams({ documentNumber }).toString()}`,
    { signal },
  );

/** El nombre con el que ese celular ya envió antes. */
export const findCensusSubmitterRequest = (phone: IPhone, signal?: AbortSignal) =>
  apiRequest<ICensusSubmitterLookup | null>(
    `${PUBLIC_PATH}/submitter?${new URLSearchParams({ countryPrefix: phone.countryPrefix, number: phone.number }).toString()}`,
    { signal },
  );

export const listCensusSubmissionsRequest = (signal?: AbortSignal) =>
  apiRequest<ICensusSubmissionResource[]>(SUBMISSIONS_PATH, { signal });

/** Las pendientes y en revisión con todo lo enviado, para sus fichas. */
export const listCensusSubmissionSheetsRequest = (signal?: AbortSignal) =>
  apiRequest<ICensusSubmissionSheetResource[]>(`${SUBMISSIONS_PATH}/sheets`, { signal });

export const getCensusSubmissionRequest =(id: string, signal?: AbortSignal) =>
  apiRequest<ICensusSubmissionDetailResource>(submissionPath(id), { signal });

export const approveCensusSubmissionRequest = (id: string, payload: ICensusApproveInput) =>
  apiRequest<{ dwellingId: string }>(`${submissionPath(id)}/approve`, { method: "POST", body: payload });

/** Reemplaza las personas de una solicitud pendiente (corregidas antes de aprobar). */
export const updateCensusSubmissionMembersRequest = (id: string, members: ICensusMemberInput[]) =>
  apiRequest<ICensusSubmissionDetailResource>(`${submissionPath(id)}/members`, { method: "PUT", body: { members } });

/** Corrige la vivienda de una solicitud pendiente (barrio, mapa, medidor…). */
export const updateCensusSubmissionDwellingRequest = (id: string, dwelling: ICensusSubmissionInput["dwelling"]) =>
  apiRequest<ICensusSubmissionDetailResource>(`${submissionPath(id)}/dwelling`, { method: "PUT", body: { dwelling } });

/** Ya se le mandó a la familia el mensaje de confirmación: pasa a «En revisión». */
export const markCensusSubmissionNotifiedRequest = (id: string) =>
  apiRequest<ICensusSubmissionDetailResource>(`${submissionPath(id)}/notified`, { method: "POST" });

export const rejectCensusSubmissionRequest =(id: string, payload: ICensusRejectInput) =>
  apiRequest<ICensusSubmissionDetailResource>(`${submissionPath(id)}/reject`, { method: "POST", body: payload });
