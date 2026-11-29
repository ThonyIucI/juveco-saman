import type { createDb } from "@juveco/db";
import { dwellings } from "@juveco/db/schema/dwellings";
import { families, familyMembers } from "@juveco/db/schema/families";
import { users } from "@juveco/db/schema/users";
import { EFamilyRelationship } from "@juveco/shared/families";
import { PHOTO_NOT_FOUND_MESSAGE, type IPhotoResource } from "@juveco/shared/photos";
import { and, eq } from "drizzle-orm";

import { dwellingCodeOf, findDwellingRow } from "./dwelling-resources";
import { badRequest, notFound } from "./errors";
import {
  createDwellingFolder,
  isDriveConfigured,
  isFileInFolder,
  listFiles,
  renameFile,
  trashFile,
} from "./google-drive";
import { assertValidPhotos, dwellingFolderName, photoResponse, uploadPhotos, withDrive } from "./photo-uploads";

type TDb = ReturnType<typeof createDb>;

const NO_PHOTOS_MESSAGE = "Elige al menos una foto.";

/* Los apellidos del jefe(a) de la primera familia, para el nombre de la carpeta. */
const headLastNamesOf = async (db: TDb, dwellingId: string): Promise<string | null> => {
  const head = await db
    .select({ paternal: users.paternalLastName, maternal: users.maternalLastName })
    .from(familyMembers)
    .innerJoin(families, eq(families.id, familyMembers.familyId))
    .innerJoin(users, eq(users.id, familyMembers.userId))
    .where(and(eq(families.dwellingId, dwellingId), eq(familyMembers.relationship, EFamilyRelationship.HEAD)))
    .orderBy(families.createdAt)
    .get();
  const lastNames = head ? [head.paternal, head.maternal].filter(Boolean).join(" ") : "";
  return lastNames || null;
};

/** Las fotos de la vivienda; sin carpeta, ninguna (ni se pregunta a Drive). */
export const listDwellingPhotos = async (db: TDb, id: string): Promise<IPhotoResource[]> => {
  const row = await findDwellingRow(db, id);
  const folderId = row.photosFolderId;
  return folderId ? withDrive(() => listFiles(folderId)) : [];
};

/** Agrega fotos (hasta 5 en total). La carpeta se crea con la primera. Devuelve todas. */
export const addDwellingPhotos = async (db: TDb, id: string, files: File[]): Promise<IPhotoResource[]> => {
  const row = await findDwellingRow(db, id);
  if (files.length === 0) {
    throw badRequest(NO_PHOTOS_MESSAGE);
  }
  assertValidPhotos(files);
  return withDrive(async () => {
    const existing = row.photosFolderId ? await listFiles(row.photosFolderId) : [];
    assertValidPhotos(files, existing.length);
    let folderId = row.photosFolderId;
    if (!folderId) {
      folderId = await createDwellingFolder(dwellingFolderName(dwellingCodeOf(row), await headLastNamesOf(db, row.id)));
      await db.update(dwellings).set({ photosFolderId: folderId }).where(eq(dwellings.id, row.id));
    }
    await uploadPhotos(folderId, files);
    return saveCount(db, row.id, await listFiles(folderId));
  });
};

/* Anota cuántas quedaron (para el filtro «sin fotos») y las devuelve. */
const saveCount = async (db: TDb, dwellingId: string, photos: IPhotoResource[]): Promise<IPhotoResource[]> => {
  await db.update(dwellings).set({ photoCount: photos.length }).where(eq(dwellings.id, dwellingId));
  return photos;
};

/** Manda la foto a la papelera de Drive. Devuelve las que quedan. */
export const removeDwellingPhoto = async (db: TDb, id: string, fileId: string): Promise<IPhotoResource[]> => {
  const row = await findDwellingRow(db, id);
  const folderId = row.photosFolderId;
  return withDrive(async () => {
    if (!folderId || !(await isFileInFolder(fileId, folderId))) {
      throw notFound(PHOTO_NOT_FOUND_MESSAGE);
    }
    await trashFile(fileId);
    return saveCount(db, row.id, await listFiles(folderId));
  });
};

/**
 * Pone a la carpeta el nombre que le toca hoy («SR-0001 - Familia <apellidos del jefe>»): al cambiar
 * el jefe o la primera familia, Drive sigue siendo fácil de recorrer. Si falla, solo queda en el log.
 */
export const syncDwellingFolderName = async (db: TDb, id: string): Promise<void> => {
  try {
    const row = await findDwellingRow(db, id);
    if (!row.photosFolderId || !isDriveConfigured()) {
      return;
    }
    await renameFile(row.photosFolderId, dwellingFolderName(dwellingCodeOf(row), await headLastNamesOf(db, row.id)));
  } catch (error) {
    console.error(error);
  }
};

export const dwellingPhotoResponse = async (db: TDb, id: string, fileId: string): Promise<Response> => {
  const row = await findDwellingRow(db, id);
  return photoResponse(row.photosFolderId, fileId);
};
