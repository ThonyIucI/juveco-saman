import type { IPhotoResource } from "@juveco/shared/photos";
import { toast } from "sonner";

import { useRequest } from "@/common/hooks/use-request";
import {
  addDwellingPhotosRequest,
  listDwellingPhotosRequest,
  removeDwellingPhotoRequest,
} from "@/modules/dwellings/services/dwelling-photo.service";

/**
 * Las fotos de una vivienda: listar, agregar y quitar. Cada escritura responde la lista completa y
 * reemplaza la que se ve.
 */
export const useDwellingPhotos = () => {
  const list = useRequest<IPhotoResource[]>();
  const write = useRequest<IPhotoResource[]>();

  const handler = (dwellingId: string, signal?: AbortSignal) =>
    list.handleRequest(() => listDwellingPhotosRequest(dwellingId, signal));

  const add = async (dwellingId: string, photos: Blob[]) => {
    const saved = await write.handleRequest(async () => {
      const result = await addDwellingPhotosRequest(dwellingId, photos);
      toast.success(photos.length === 1 ? "Foto guardada" : `${photos.length} fotos guardadas`);
      return result;
    });
    if (saved) {
      list.setData(() => saved);
    }
    return saved;
  };

  const remove = async (dwellingId: string, photoId: string) => {
    const saved = await write.handleRequest(async () => {
      const result = await removeDwellingPhotoRequest(dwellingId, photoId);
      toast.success("Foto eliminada");
      return result;
    });
    if (saved) {
      list.setData(() => saved);
    }
    return saved;
  };

  return { photos: list.data, loading: list.loading, isSaving: write.loading, handler, add, remove };
};
