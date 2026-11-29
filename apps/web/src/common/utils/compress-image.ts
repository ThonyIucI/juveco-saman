import { PHOTO_JPEG_QUALITY, PHOTO_MAX_SIDE_PX } from "@juveco/shared/photos";

const JPEG = "image/jpeg";

const canvasToBlob = (canvas: HTMLCanvasElement): Promise<Blob> =>
  new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("No se pudo comprimir la foto."))),
      JPEG,
      PHOTO_JPEG_QUALITY,
    ),
  );

/**
 * Achica la foto a 1600 px de lado mayor y la pasa a JPEG antes de subirla (decisión 12): una
 * foto de celular de 4–8 MB queda en unos 300–600 KB y sube rápido con poca señal. Respeta la
 * orientación de la cámara (`from-image`), así no llega acostada.
 */
export const compressImage = async (file: Blob): Promise<Blob> => {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  try {
    const scale = Math.min(1, PHOTO_MAX_SIDE_PX / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const context = canvas.getContext("2d");
    if (!context) {
      throw new Error("No se pudo comprimir la foto.");
    }
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return await canvasToBlob(canvas);
  } finally {
    bitmap.close();
  }
};
