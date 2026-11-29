import { PHOTOS_MAX } from "@juveco/shared/photos";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { compressImage } from "@/common/utils/compress-image";
import { clearStoredPhotos, deleteStoredPhoto, loadStoredPhotos, saveStoredPhoto } from "@/common/utils/photo-store";

const COMPRESS_ERROR_MESSAGE = "No pudimos leer una de las fotos. Prueba con otra.";

/** Una foto elegida, aún sin subir: ya comprimida, con su URL local para la miniatura. */
export interface ILocalPhoto {
  key: string;
  blob: Blob;
  url: string;
}

/* No `crypto.randomUUID()`: el navegador solo lo da en https (ver `newPersonKey` del formulario). */
const newPhotoKey = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

interface IUseLocalPhotosOptions {
  /** Guardarlas en el celular (IndexedDB) para recuperarlas al recargar: el formulario público. */
  isPersisted?: boolean;
}

/**
 * Fotos elegidas antes de enviar: se comprimen al elegirlas (1600 px, JPEG), hasta 5. Con
 * `isPersisted`, sobreviven a una recarga. `clear` las quita (al enviar o al empezar de cero).
 */
export const useLocalPhotos = ({ isPersisted = false }: IUseLocalPhotosOptions = {}) => {
  const [photos, setPhotos] = useState<ILocalPhoto[]>([]);
  const [isAdding, setIsAdding] = useState(false);
  const photosRef = useRef<ILocalPhoto[]>([]);
  photosRef.current = photos;

  /* Las URL locales ocupan memoria: se sueltan al salir. */
  useEffect(() => () => photosRef.current.forEach((photo) => URL.revokeObjectURL(photo.url)), []);

  useEffect(() => {
    if (!isPersisted) {
      return;
    }
    let isActive = true;
    loadStoredPhotos().then((stored) => {
      if (isActive && stored.length > 0) {
        setPhotos(stored.map((photo) => ({ key: photo.key, blob: photo.blob, url: URL.createObjectURL(photo.blob) })));
      }
    });
    return () => {
      isActive = false;
    };
  }, [isPersisted]);

  const add = useCallback(
    async (files: File[]) => {
      const free = PHOTOS_MAX - photosRef.current.length;
      const chosen = files.slice(0, Math.max(0, free));
      if (chosen.length === 0) {
        return;
      }
      setIsAdding(true);
      try {
        for (const file of chosen) {
          try {
            const blob = await compressImage(file);
            const photo: ILocalPhoto = { key: newPhotoKey(), blob, url: URL.createObjectURL(blob) };
            setPhotos((current) => [...current, photo]);
            if (isPersisted) {
              await saveStoredPhoto({ key: photo.key, blob, createdAt: Date.now() });
            }
          } catch {
            toast.error(COMPRESS_ERROR_MESSAGE);
          }
        }
      } finally {
        setIsAdding(false);
      }
    },
    [isPersisted],
  );

  const remove = useCallback(
    (key: string) => {
      const removed = photosRef.current.find((photo) => photo.key === key);
      if (removed) {
        URL.revokeObjectURL(removed.url);
      }
      setPhotos((current) => current.filter((photo) => photo.key !== key));
      if (isPersisted) {
        void deleteStoredPhoto(key);
      }
    },
    [isPersisted],
  );

  const clear = useCallback(() => {
    photosRef.current.forEach((photo) => URL.revokeObjectURL(photo.url));
    setPhotos([]);
    if (isPersisted) {
      void clearStoredPhotos();
    }
  }, [isPersisted]);

  return { photos, isAdding, add, remove, clear };
};
