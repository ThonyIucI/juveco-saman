import { PHOTOS_FIELD, type IPhotoResource } from "@juveco/shared/photos";

import { apiRequest, apiUrl } from "@/lib/api";

const photosPath = (dwellingId: string) => `/dwellings/${dwellingId}/photos`;

/** La imagen, servida por la API (los archivos de Drive son privados). */
export const dwellingPhotoUrl = (dwellingId: string, photoId: string) =>
  apiUrl(`${photosPath(dwellingId)}/${photoId}`);

export const listDwellingPhotosRequest = (dwellingId: string, signal?: AbortSignal) =>
  apiRequest<IPhotoResource[]>(photosPath(dwellingId), { signal });

/** Sube fotos ya comprimidas; devuelve todas las de la vivienda. */
export const addDwellingPhotosRequest = (dwellingId: string, photos: Blob[]) => {
  const body = new FormData();
  photos.forEach((photo, index) => body.append(PHOTOS_FIELD, photo, `foto-${index + 1}.jpg`));
  return apiRequest<IPhotoResource[]>(photosPath(dwellingId), { method: "POST", body });
};

/** La manda a la papelera de Drive; devuelve las que quedan. */
export const removeDwellingPhotoRequest = (dwellingId: string, photoId: string) =>
  apiRequest<IPhotoResource[]>(`${photosPath(dwellingId)}/${photoId}`, { method: "DELETE" });
