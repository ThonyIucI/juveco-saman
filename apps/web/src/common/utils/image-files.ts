/**
 * Copiar y descargar imágenes servidas por la API (las fotos de Drive son privadas: van con la
 * sesión). Lo usan las evidencias de la ficha de empadronamiento (Thony, 2026-12-01).
 */

/* Entre descarga y descarga: sin pausa, el navegador descarta algunas o las junta. */
const DOWNLOAD_GAP_MS = 400;

const EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/heic": "heic",
};

/** Guarda un archivo armado en el navegador con ese nombre. */
export const downloadBlob = (blob: Blob, fileName: string): void => {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  URL.revokeObjectURL(url);
};

/** La imagen como archivo, con la cookie de sesión. */
export const fetchImageBlob = async (url: string): Promise<Blob> => {
  const response = await fetch(url, { credentials: "include" });
  if (!response.ok) {
    throw new Error(`No se pudo traer la imagen (${response.status}).`);
  }
  return response.blob();
};

/* Chrome solo copia imágenes PNG: una JPG se redibuja como PNG. */
const toPngBlob = async (blob: Blob): Promise<Blob> => {
  if (blob.type === "image/png") {
    return blob;
  }
  const bitmap = await createImageBitmap(blob);
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0);
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((png) => (png ? resolve(png) : reject(new Error("No se pudo convertir la imagen."))), "image/png"),
  );
};

/** Por qué no se pudo copiar, en palabras; `null` si se copió. */
export type TImageCopyFailure = string | null;

/**
 * Copia la imagen al portapapeles para pegarla en WhatsApp u otro lado. Se llama directo desde el
 * clic: la imagen se pide **dentro** del `ClipboardItem` (como promesa), así Safari y Chrome no
 * pierden el permiso del toque mientras llega.
 */
export const copyImageFromUrl = async (url: string): Promise<TImageCopyFailure> => {
  if (!window.isSecureContext) {
    return "la página no está en https (por la IP local el navegador no deja copiar)";
  }
  if (typeof ClipboardItem === "undefined" || !navigator.clipboard?.write) {
    return "este navegador no deja copiar imágenes";
  }
  try {
    const png = fetchImageBlob(url).then(toPngBlob);
    await navigator.clipboard.write([new ClipboardItem({ "image/png": png })]);
    return null;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
};

const fileNameOf = (baseName: string, blob: Blob): string => `${baseName}.${EXTENSIONS[blob.type] ?? "jpg"}`;

/** Descarga una imagen; `baseName` sin extensión («SR-0001 foto 1»). */
export const downloadImageFromUrl = async (url: string, baseName: string): Promise<void> => {
  const blob = await fetchImageBlob(url);
  downloadBlob(blob, fileNameOf(baseName, blob));
};

const wait = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));

export interface IImageDownload {
  url: string;
  baseName: string;
}

/**
 * Descarga varias imágenes una tras otra, cada una como su propio archivo (sin .zip: Thony,
 * 2026-12-01). Devuelve cuántas se descargaron; si una falla, sigue con las demás.
 */
export const downloadImagesInOrder = async (images: IImageDownload[]): Promise<number> => {
  let downloaded = 0;
  for (const [index, image] of images.entries()) {
    try {
      await downloadImageFromUrl(image.url, image.baseName);
      downloaded += 1;
    } catch {
      /* Se cuenta como no descargada y se sigue con la siguiente. */
    }
    if (index < images.length - 1) {
      await wait(DOWNLOAD_GAP_MS);
    }
  }
  return downloaded;
};
