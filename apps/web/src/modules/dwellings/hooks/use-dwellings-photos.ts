import type { IPhotoResource } from "@juveco/shared/photos";
import { useState } from "react";

import { listDwellingPhotosRequest } from "@/modules/dwellings/services/dwelling-photo.service";

/* Pedidos a la vez: cada uno consulta Drive; de a pocos no se satura ni el navegador ni la API. */
const CONCURRENT_REQUESTS = 4;

/**
 * Las fotos de varias viviendas, para las evidencias de las fichas (Thony, 2026-12-01). Se piden
 * solo las de viviendas que tienen fotos. Mientras llegan, `pendingCount` dice cuántas faltan; las
 * que fallan quedan en `failedIds` para avisarlo, no se pierden en silencio. Con `listRequest`
 * sirve también para las fotos de las solicitudes.
 */
export const useDwellingsPhotos = (
  listRequest: (id: string) => Promise<IPhotoResource[]> = listDwellingPhotosRequest,
) => {
  const [photosByDwelling, setPhotosByDwelling] = useState<ReadonlyMap<string, IPhotoResource[]>>(new Map());
  const [pendingCount, setPendingCount] = useState(0);
  const [failedIds, setFailedIds] = useState<string[]>([]);

  const handler = async (dwellingIds: string[]) => {
    /* Se puede llamar de nuevo con otras viviendas (al quitar «Solo con daño»): suma, no reinicia. */
    const queue = [...dwellingIds];
    setPendingCount((current) => current + queue.length);

    const worker = async () => {
      for (let id = queue.shift(); id !== undefined; id = queue.shift()) {
        const dwellingId = id;
        try {
          const photos = await listRequest(dwellingId);
          setPhotosByDwelling((current) => new Map(current).set(dwellingId, photos));
        } catch {
          setFailedIds((current) => [...current, dwellingId]);
          setPhotosByDwelling((current) => new Map(current).set(dwellingId, []));
        } finally {
          setPendingCount((current) => current - 1);
        }
      }
    };

    await Promise.all(Array.from({ length: Math.min(CONCURRENT_REQUESTS, queue.length) }, worker));
  };

  return { photosByDwelling, pendingCount, failedIds, handler };
};
