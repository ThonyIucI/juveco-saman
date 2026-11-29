/**
 * Fotos de las viviendas (decisión 12): viven en Google Drive, en una carpeta por vivienda. Los
 * archivos son privados: el panel los ve a través del servidor, nunca con un enlace público.
 */

/** Máximo de fotos por vivienda (y por solicitud). */
export const PHOTOS_MAX = 5;

/** El navegador las comprime a este lado mayor, en JPEG, antes de subirlas. */
export const PHOTO_MAX_SIDE_PX = 1600;
export const PHOTO_JPEG_QUALITY = 0.8;

/** Tope por archivo en el servidor: ya comprimida pesa unos 300–600 KB. */
export const PHOTO_MAX_BYTES = 2 * 1024 * 1024;

export const PHOTO_ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

/** Nombre del campo de archivos en los envíos `multipart/form-data`. */
export const PHOTOS_FIELD = "photos";
/** Nombre del campo con el JSON del formulario público cuando va con fotos. */
export const PAYLOAD_FIELD = "payload";

export const PHOTOS_TOO_MANY_MESSAGE = `Puedes subir hasta ${PHOTOS_MAX} fotos por vivienda.`;
export const PHOTO_INVALID_MESSAGE = "Solo se aceptan fotos (JPG, PNG o WEBP) de hasta 2 MB.";
export const PHOTOS_UNAVAILABLE_MESSAGE = "Las fotos no están disponibles en este momento. Intenta más tarde.";
export const PHOTO_NOT_FOUND_MESSAGE = "No encontramos esa foto.";

/** Una foto guardada: su id en Drive. La imagen se pide a la ruta de la vivienda o solicitud. */
export interface IPhotoResource {
  id: string;
  createdAt: string;
}

/** Respuesta del formulario público: si las fotos no se pudieron guardar, la solicitud igual queda. */
export interface ICensusSubmitResult {
  id: string;
  isPhotosFailed: boolean;
}
