import { PHOTOS_MAX } from "@juveco/shared/photos";
import { useState } from "react";
import { toast } from "sonner";

import ConfirmModal from "@/common/components/confirm-modal";
import PhotoGrid, { type IPhotoItem } from "@/common/components/photo-grid";
import { compressImage } from "@/common/utils/compress-image";
import type { useDwellingPhotos } from "@/modules/dwellings/hooks/use-dwelling-photos";
import { dwellingPhotoUrl } from "@/modules/dwellings/services/dwelling-photo.service";

const COMPRESS_ERROR_MESSAGE = "No pudimos leer una de las fotos. Prueba con otra.";

interface IDwellingPhotoManagerProps {
  dwellingId: string;
  /** El estado de las fotos lo tiene quien muestra la lista (así se ve igual en todos lados). */
  controller: ReturnType<typeof useDwellingPhotos>;
}

/**
 * Las fotos ya guardadas de una vivienda: agregar (se comprimen y se suben al toque) y quitar con
 * confirmación (van a la papelera de Drive). Hasta 5.
 */
export default function DwellingPhotoManager({ dwellingId, controller }: IDwellingPhotoManagerProps) {
  const [isCompressing, setIsCompressing] = useState(false);
  const [removing, setRemoving] = useState<IPhotoItem | null>(null);
  const photos = controller.photos ?? [];

  const add = async (files: File[]) => {
    const chosen = files.slice(0, Math.max(0, PHOTOS_MAX - photos.length));
    if (chosen.length === 0) {
      return;
    }
    setIsCompressing(true);
    try {
      const blobs = await Promise.all(chosen.map((file) => compressImage(file)));
      await controller.add(dwellingId, blobs);
    } catch {
      toast.error(COMPRESS_ERROR_MESSAGE);
    } finally {
      setIsCompressing(false);
    }
  };

  const confirmRemove = async () => {
    if (!removing) {
      return;
    }
    await controller.remove(dwellingId, removing.key);
    setRemoving(null);
  };

  return (
    <>
      <PhotoGrid
        photos={photos.map((photo) => ({ key: photo.id, src: dwellingPhotoUrl(dwellingId, photo.id) }))}
        onAdd={add}
        onRemove={setRemoving}
        isBusy={isCompressing || controller.isSaving}
      />
      <ConfirmModal
        open={removing !== null}
        title="¿Eliminar esta foto?"
        description="Se quita de la vivienda. Queda 30 días en la papelera de Google Drive por si hace falta recuperarla."
        confirmLabel="Eliminar"
        variant="destructive"
        loading={controller.isSaving}
        onConfirm={confirmRemove}
        onCancel={() => setRemoving(null)}
      />
    </>
  );
}
