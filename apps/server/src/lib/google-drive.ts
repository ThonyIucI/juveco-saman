import { env } from "@juveco/env/server";
import type { IPhotoResource } from "@juveco/shared/photos";

/**
 * Google Drive por su API REST, con la cuenta Gmail de Thony (decisión 12). Una cuenta de
 * servicio no sirve: no tiene espacio en un Drive personal. El permiso es `drive.file`: la app
 * solo ve lo que ella misma creó, por eso crea su carpeta raíz la primera vez y la busca por nombre.
 */

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const FILES_URL = "https://www.googleapis.com/drive/v3/files";
const UPLOAD_URL = "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id";
const FOLDER_MIME = "application/vnd.google-apps.folder";
const DEFAULT_ROOT_FOLDER = "Viviendas";
const PENDING_FOLDER = "Pendientes";
const DRIVE_ROOT = "root";
/* Se renueva un minuto antes de vencer, para no usar un token que muere en pleno pedido. */
const TOKEN_MARGIN_MS = 60_000;
const MS_PER_SECOND = 1000;

/** Drive no respondió como se esperaba: quien llama decide si avisa o sigue sin fotos. */
export class DriveError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DriveError";
  }
}

/* Viven lo que vive el isolate del Worker: ahorran pedidos entre requests seguidos. */
let cachedToken: { value: string; expiresAt: number } | null = null;
const folderCache = new Map<string, string>();

export const isDriveConfigured = (): boolean =>
  Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET && env.GOOGLE_REFRESH_TOKEN);

const accessToken = async (): Promise<string> => {
  if (cachedToken && cachedToken.expiresAt > Date.now()) {
    return cachedToken.value;
  }
  if (!isDriveConfigured()) {
    throw new DriveError("Drive no está configurado.");
  }
  const response = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID ?? "",
      client_secret: env.GOOGLE_CLIENT_SECRET ?? "",
      refresh_token: env.GOOGLE_REFRESH_TOKEN ?? "",
      grant_type: "refresh_token",
    }),
  });
  if (!response.ok) {
    throw new DriveError(`No se pudo renovar el token de Drive (${response.status}).`);
  }
  const data = (await response.json()) as { access_token: string; expires_in: number };
  cachedToken = {
    value: data.access_token,
    expiresAt: Date.now() + data.expires_in * MS_PER_SECOND - TOKEN_MARGIN_MS,
  };
  return data.access_token;
};

const driveFetch = async (url: string, init: RequestInit = {}): Promise<Response> => {
  const token = await accessToken();
  const headers = new Headers(init.headers);
  headers.set("authorization", `Bearer ${token}`);
  const response = await fetch(url, { ...init, headers });
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new DriveError(`Drive respondió ${response.status}: ${detail.slice(0, 300)}`);
  }
  return response;
};

const driveJson = async <T>(url: string, init?: RequestInit): Promise<T> =>
  (await (await driveFetch(url, init)).json()) as T;

/* Las comillas y barras dentro de una búsqueda de Drive van escapadas. */
const quote = (value: string): string => `'${value.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`;

const createFolder = async (name: string, parentId: string): Promise<string> => {
  const created = await driveJson<{ id: string }>(`${FILES_URL}?fields=id`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name, mimeType: FOLDER_MIME, parents: [parentId] }),
  });
  return created.id;
};

/* Busca la carpeta por nombre dentro de su padre (solo entre las que creó la app); si no está, la crea. */
const findOrCreateFolder = async (name: string, parentId: string): Promise<string> => {
  const cacheKey = `${parentId}/${name}`;
  const cached = folderCache.get(cacheKey);
  if (cached) {
    return cached;
  }
  const query = [`name = ${quote(name)}`, `mimeType = '${FOLDER_MIME}'`, `${quote(parentId)} in parents`, "trashed = false"];
  const found = await driveJson<{ files: { id: string }[] }>(
    `${FILES_URL}?${new URLSearchParams({ q: query.join(" and "), fields: "files(id)", pageSize: "1" }).toString()}`,
  );
  const id = found.files[0]?.id ?? (await createFolder(name, parentId));
  folderCache.set(cacheKey, id);
  return id;
};

const rootFolderId = (): Promise<string> =>
  findOrCreateFolder(env.DRIVE_ROOT_FOLDER?.trim() || DEFAULT_ROOT_FOLDER, DRIVE_ROOT);

/** Una carpeta nueva para una solicitud pendiente: `Viviendas/Pendientes/<id>`. */
export const createPendingFolder = async (submissionId: string): Promise<string> => {
  const pendingId = await findOrCreateFolder(PENDING_FOLDER, await rootFolderId());
  return createFolder(submissionId, pendingId);
};

/** Una carpeta nueva para una vivienda: `Viviendas/<nombre>`. */
export const createDwellingFolder = async (name: string): Promise<string> => createFolder(name, await rootFolderId());

/** Sube un archivo a la carpeta y devuelve su id. */
export const uploadFile = async (folderId: string, file: Blob, name: string): Promise<string> => {
  const boundary = `juveco-${crypto.randomUUID()}`;
  const metadata = JSON.stringify({ name, parents: [folderId] });
  const body = new Blob([
    `--${boundary}\r\ncontent-type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n`,
    `--${boundary}\r\ncontent-type: ${file.type || "image/jpeg"}\r\n\r\n`,
    file,
    `\r\n--${boundary}--`,
  ]);
  const created = await driveJson<{ id: string }>(UPLOAD_URL, {
    method: "POST",
    headers: { "content-type": `multipart/related; boundary=${boundary}` },
    body,
  });
  return created.id;
};

/** Las fotos de una carpeta, de la más vieja a la más nueva. */
export const listFiles = async (folderId: string): Promise<IPhotoResource[]> => {
  const params = new URLSearchParams({
    q: `${quote(folderId)} in parents and trashed = false`,
    fields: "files(id,createdTime)",
    orderBy: "createdTime",
    pageSize: "50",
  });
  const found = await driveJson<{ files: { id: string; createdTime: string }[] }>(`${FILES_URL}?${params.toString()}`);
  return found.files.map((file) => ({ id: file.id, createdAt: file.createdTime }));
};

/** Si el archivo está (sin borrar) dentro de esa carpeta: así nadie pide un archivo ajeno por su id. */
export const isFileInFolder = async (fileId: string, folderId: string): Promise<boolean> => {
  try {
    const file = await driveJson<{ parents?: string[]; trashed?: boolean }>(
      `${FILES_URL}/${encodeURIComponent(fileId)}?fields=parents,trashed`,
    );
    return !file.trashed && (file.parents ?? []).includes(folderId);
  } catch {
    return false;
  }
};

/** El contenido del archivo, para pasarlo tal cual al navegador. */
export const downloadFile = (fileId: string): Promise<Response> =>
  driveFetch(`${FILES_URL}/${encodeURIComponent(fileId)}?alt=media`);

/** Mueve la carpeta a la raíz y le cambia el nombre (al aprobar la solicitud o al cambiar el jefe). */
export const moveToRootAndRename = async (folderId: string, name: string): Promise<void> => {
  const [current, rootId] = await Promise.all([
    driveJson<{ parents?: string[] }>(`${FILES_URL}/${encodeURIComponent(folderId)}?fields=parents`),
    rootFolderId(),
  ]);
  const params = new URLSearchParams({ addParents: rootId, removeParents: (current.parents ?? []).join(","), fields: "id" });
  await driveFetch(`${FILES_URL}/${encodeURIComponent(folderId)}?${params.toString()}`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name }),
  });
};

/** Le cambia el nombre a un archivo o carpeta (p. ej. al cambiar el jefe de hogar). */
export const renameFile = async (fileId: string, name: string): Promise<void> => {
  await driveFetch(`${FILES_URL}/${encodeURIComponent(fileId)}?fields=id`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name }),
  });
};

/** A la papelera de Drive (30 días para recuperarlo), no borrado del todo. */
export const trashFile = async (fileId: string): Promise<void> => {
  await driveFetch(`${FILES_URL}/${encodeURIComponent(fileId)}?fields=id`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ trashed: true }),
  });
};
