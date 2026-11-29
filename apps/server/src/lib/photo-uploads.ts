import {
  PHOTO_ACCEPTED_TYPES,
  PHOTO_INVALID_MESSAGE,
  PHOTO_MAX_BYTES,
  PHOTO_NOT_FOUND_MESSAGE,
  PHOTOS_FIELD,
  PHOTOS_MAX,
  PHOTOS_TOO_MANY_MESSAGE,
  PHOTOS_UNAVAILABLE_MESSAGE,
} from "@juveco/shared/photos";

import { AppError, badRequest, notFound } from "./errors";
import { DriveError, downloadFile, isDriveConfigured, isFileInFolder, uploadFile } from "./google-drive";

const SERVICE_UNAVAILABLE = 503;
/* La foto no cambia nunca (se borra y se sube otra): el navegador puede guardarla un día. */
const PHOTO_CACHE_CONTROL = "private, max-age=86400";

type TParsedBody = Record<string, string | File | (string | File)[]>;

/** Los archivos del campo `photos` de un `multipart/form-data` (uno o varios). */
export const photosFromBody = (body: TParsedBody): File[] => {
  const value = body[PHOTOS_FIELD];
  const values = Array.isArray(value) ? value : value === undefined ? [] : [value];
  return values.filter((item): item is File => item instanceof File);
};

/** Solo imágenes livianas y, sumadas a las que ya hay, no más de 5. */
export const assertValidPhotos = (files: File[], existingCount = 0): void => {
  if (existingCount + files.length > PHOTOS_MAX) {
    throw badRequest(PHOTOS_TOO_MANY_MESSAGE);
  }
  const isAccepted = (file: File) =>
    (PHOTO_ACCEPTED_TYPES as readonly string[]).includes(file.type) && file.size > 0 && file.size <= PHOTO_MAX_BYTES;
  if (!files.every(isAccepted)) {
    throw badRequest(PHOTO_INVALID_MESSAGE);
  }
};

/** Sube todas a la carpeta, a la vez. El nombre lleva la fecha para ordenarlas a simple vista en Drive. */
export const uploadPhotos = (folderId: string, files: File[]): Promise<string[]> => {
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
  return Promise.all(files.map((file, index) => uploadFile(folderId, file, `foto-${stamp}-${index + 1}.jpg`)));
};

/** «SR-0001 - Familia Pérez Ruiz»; sin apellidos del jefe, solo el código. */
export const dwellingFolderName = (code: string, headLastNames: string | null): string =>
  headLastNames ? `${code} - Familia ${headLastNames}` : code;

/**
 * Corre algo de Drive desde el panel: si Drive no está configurado o falla, un 503 con un mensaje
 * claro en vez de un error genérico. El detalle técnico va al log.
 */
export const withDrive = async <T>(run: () => Promise<T>): Promise<T> => {
  if (!isDriveConfigured()) {
    throw new AppError(SERVICE_UNAVAILABLE, PHOTOS_UNAVAILABLE_MESSAGE);
  }
  try {
    return await run();
  } catch (error) {
    if (error instanceof DriveError) {
      console.error(error);
      throw new AppError(SERVICE_UNAVAILABLE, PHOTOS_UNAVAILABLE_MESSAGE);
    }
    throw error;
  }
};

/** La imagen, pasada por el servidor: solo si el archivo es de esa carpeta (nunca un enlace público). */
export const photoResponse = async (folderId: string | null, fileId: string): Promise<Response> =>
  withDrive(async () => {
    if (!folderId || !(await isFileInFolder(fileId, folderId))) {
      throw notFound(PHOTO_NOT_FOUND_MESSAGE);
    }
    const file = await downloadFile(fileId);
    return new Response(file.body, {
      headers: {
        "content-type": file.headers.get("content-type") ?? "image/jpeg",
        "cache-control": PHOTO_CACHE_CONTROL,
      },
    });
  });
