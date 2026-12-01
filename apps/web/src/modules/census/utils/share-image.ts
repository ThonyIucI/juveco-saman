import { domToBlob } from "modern-screenshot";

/**
 * Compartir el resumen de una vivienda como imagen (Thony, 2026-11-30). Un enlace de WhatsApp
 * abre el chat de un número, pero no puede adjuntar una imagen. Por eso la imagen se copia y se
 * abre el chat de la persona elegida, con el texto ya escrito, para pegarla. Si no se puede
 * copiar: el menú de compartir del teléfono o, sin él, la descarga.
 *
 * La imagen se prepara **antes** del clic: el navegador solo deja compartir, copiar y abrir
 * pestañas justo después de tocar un botón, y armar la imagen toma un momento.
 */

/* Nítida en pantallas comunes; más no agrega nada y pesa más. */
const IMAGE_SCALE = 2;

export const captureImage = async (node: HTMLElement): Promise<Blob> => {
  const blob = await domToBlob(node, {
    scale: IMAGE_SCALE,
    type: "image/png",
    backgroundColor: getComputedStyle(node).backgroundColor,
  });
  if (!blob) {
    throw new Error("No se pudo armar la imagen.");
  }
  return blob;
};

export type TShareResult = "shared" | "cancelled" | "copied" | "downloaded";

const download = (blob: Blob, fileName: string) => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
};

/*
  El menú de compartir del teléfono. Solo existe en páginas con https: por la IP local (http) no
  aparece. Se pregunta sin esperar nada, para no gastar el permiso del clic.
*/
const canShareFile = (file: File): boolean => {
  try {
    return Boolean(navigator.canShare?.({ files: [file] }));
  } catch {
    return false;
  }
};

const shareWithSystem = async (file: File, text: string): Promise<TShareResult> => {
  try {
    /* WhatsApp lo pone como pie de la imagen. */
    await navigator.share({ files: [file], text });
    return "shared";
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      return "cancelled";
    }
    throw error;
  }
};

/** Por qué no se pudo copiar, en palabras; `null` si se copió. */
type TCopyFailure = string | null;

const errorText = (error: unknown): string =>
  error instanceof Error ? `${error.name}: ${error.message}` : String(error);

/*
  Copia la imagen. Se llama **sin ninguna espera antes** desde el clic: algunos navegadores solo
  dejan copiar en ese instante. Devuelve el motivo si falla, para verlo en el aviso y no adivinar.
*/
const copyImage = async (blob: Blob): Promise<TCopyFailure> => {
  if (!window.isSecureContext) {
    return "la página no está en https (por la IP local el navegador no deja copiar)";
  }
  if (typeof ClipboardItem === "undefined" || !navigator.clipboard?.write) {
    return "este navegador no deja copiar imágenes";
  }
  try {
    /* Chrome solo acepta PNG y revisa que el tipo coincida. */
    const png = blob.type === "image/png" ? blob : new Blob([blob], { type: "image/png" });
    await navigator.clipboard.write([new ClipboardItem({ "image/png": png })]);
    return null;
  } catch (error) {
    return errorText(error);
  }
};

/** Abre el chat en otra pestaña; `false` si el navegador la bloqueó. */
export const openChat = (chatUrl: string): boolean => {
  const tab = window.open(chatUrl, "_blank");
  if (!tab) {
    return false;
  }
  /* Sin `noopener` para saber si abrió; se corta el vínculo a mano. */
  tab.opener = null;
  return true;
};

export interface IShareOutcome {
  result: TShareResult;
  /** Había chat que abrir y el navegador no lo dejó: hay que ofrecerlo con otro clic. */
  isChatBlocked: boolean;
  /** Si se descargó en vez de copiar: por qué. */
  copyFailure: TCopyFailure;
}

/**
 * Comparte la imagen con su texto. Llamar directo desde el clic, sin esperar nada antes.
 * `chatUrl` es el chat que se abre en la computadora (ya con el texto) para pegar la imagen;
 * `null` si no hay a quién.
 *
 * Primero se copia y **después** se abre el chat: copiar solo funciona con la página al frente, y
 * la pestaña nueva le quitaba el foco (Thony, 2026-11-30: «abrió el chat, pero no copió la imagen»).
 */
export const shareImage = async (
  blob: Blob,
  fileName: string,
  text: string,
  chatUrl: string | null,
): Promise<IShareOutcome> => {
  /*
    Primero copiar y abrir el chat del contacto, también en el celular (Thony, 2026-11-30): el
    menú de compartir obliga a buscar el contacto a mano. Ese menú queda para cuando no se pudo
    copiar; y si tampoco existe, se descarga.
  */
  const copyFailure = await copyImage(blob);
  if (!copyFailure) {
    const isChatBlocked = chatUrl !== null && !openChat(chatUrl);
    return { result: "copied", isChatBlocked, copyFailure: null };
  }

  const file = new File([blob], fileName, { type: "image/png" });
  if (canShareFile(file)) {
    return { result: await shareWithSystem(file, text), isChatBlocked: false, copyFailure };
  }
  download(blob, fileName);
  const isChatBlocked = chatUrl !== null && !openChat(chatUrl);
  return { result: "downloaded", isChatBlocked, copyFailure };
};
