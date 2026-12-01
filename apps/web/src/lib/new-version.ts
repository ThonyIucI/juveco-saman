/**
 * Después de un deploy, una pestaña que quedó abierta con la versión anterior pide el código
 * de una pantalla (`route-XXXX.js`) que ya no existe: el service worker nuevo borró los
 * archivos viejos. La salida es recargar para traer la versión nueva.
 *
 * También pasa al revés (Thony, 2026-11-30): si durante un deploy se pide un archivo que aún no
 * subió, Cloudflare responde la página principal en su lugar, y el navegador (y el service
 * worker) la guardan como si fuera ese archivo. Recargar no basta: hay que botar esas copias.
 */

const RELOAD_KEY = "juveco:new-version-reload-at";
/* Si al recargar sigue fallando, no se entra en un bucle de recargas. */
const RELOAD_COOLDOWN_MS = 10_000;

const CHUNK_ERROR_PATTERN =
  /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|Unable to preload CSS/i;

const URL_PATTERN = /https?:\/\/\S+?\.(?:js|css)/i;

/** Si el error es de un archivo de una versión anterior que ya no está publicado. */
export const isStaleVersionError = (error: unknown): boolean =>
  error instanceof Error && CHUNK_ERROR_PATTERN.test(error.message);

const deleteServiceWorkerCopies = async (): Promise<void> => {
  if ("caches" in window) {
    const keys = await caches.keys();
    await Promise.all(keys.map((key) => caches.delete(key)));
  }
};

const unregisterServiceWorkers = async (): Promise<void> => {
  if ("serviceWorker" in navigator) {
    const registrations = await navigator.serviceWorker.getRegistrations();
    await Promise.all(registrations.map((registration) => registration.unregister()));
  }
};

/*
  Bota lo guardado que pudo quedar malo, **en orden** (2026-11-30: en paralelo se volvía a leer la
  copia mala antes de borrarla):
  1. Las copias del service worker: si no, el paso 2 las vuelve a leer.
  2. La copia del navegador del archivo que falló, pidiéndolo de nuevo al servidor.
  3. El service worker: al recargar se instala el nuevo, con copias limpias.
*/
const clearStaleCopies = async (error: unknown): Promise<void> => {
  const failedUrl = error instanceof Error ? error.message.match(URL_PATTERN)?.[0] : undefined;
  await deleteServiceWorkerCopies().catch(() => undefined);
  if (failedUrl) {
    await fetch(failedUrl, { cache: "reload" }).catch(() => undefined);
  }
  await unregisterServiceWorkers().catch(() => undefined);
};

/** Recarga la página una vez, sin las copias viejas. `false` si ya se recargó hace poco (el error es otro). */
export const reloadForNewVersion = (error?: unknown): boolean => {
  try {
    const lastReloadAt = Number(sessionStorage.getItem(RELOAD_KEY) ?? 0);
    if (Date.now() - lastReloadAt < RELOAD_COOLDOWN_MS) {
      return false;
    }
    sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
  } catch {
    /* Sin sessionStorage (modo privado estricto) igual se recarga. */
  }
  void clearStaleCopies(error).finally(() => window.location.reload());
  return true;
};
