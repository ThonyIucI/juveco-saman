import { IconButton } from "@juveco/ui/components/icon-button";
import { cn } from "@juveco/ui/lib/utils";
import { PHOTOS_MAX } from "@juveco/shared/photos";
import { Camera, ChevronLeft, ChevronRight, ImageOff, Loader2, X } from "lucide-react";
import { type ChangeEvent, useRef, useState } from "react";
import { toast } from "sonner";

import Modal from "@/common/components/modal";

/** Una foto para mostrar: local (aún sin subir) o ya guardada (servida por la API). */
export interface IPhotoItem {
  key: string;
  src: string;
}

const TILE_CLASS = "relative aspect-square overflow-hidden rounded-lg border border-border bg-muted";

const photosLabel = (count: number) => (count === 1 ? "1 foto" : `${count} fotos`);

/** Mientras trabaja: cuántas está subiendo (Thony, 2026-12-13). */
const uploadingText = (count: number) => (count > 0 ? `Subiendo ${photosLabel(count)}…` : "Subiendo…");

interface IPhotoGridProps {
  photos: IPhotoItem[];
  /** Sin `onAdd`, solo se miran (la revisión de una solicitud). */
  onAdd?: (files: File[]) => void;
  /** Sin `onRemove`, no hay ✕. Quien llama decide si confirma antes. */
  onRemove?: (photo: IPhotoItem) => void;
  /** Comprimiendo o subiendo: el recuadro de agregar muestra que trabaja. */
  isBusy?: boolean;
  /** Lo que se lee cuando no hay ninguna y no se puede agregar. */
  emptyText?: string;
}

/**
 * Las fotos de una vivienda en miniaturas cuadradas: tocar una la abre en grande. Con `onAdd` y sin
 * fotos, un recuadro punteado grande con la cámara al centro; con fotos, el recuadro «Agregar foto»
 * va como una miniatura más al final. En el celular abre la cámara o la galería (lo ofrece el
 * mismo teléfono). Hasta 5.
 */
export default function PhotoGrid({ photos, onAdd, onRemove, isBusy = false, emptyText }: IPhotoGridProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [viewing, setViewing] = useState<number | null>(null);
  const [uploadingCount, setUploadingCount] = useState(0);
  const canAdd = Boolean(onAdd) && photos.length < PHOTOS_MAX;

  const handleFiles = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    /* Se vacía para poder elegir otra vez la misma foto después de quitarla. */
    event.target.value = "";
    if (files.length === 0) {
      return;
    }
    /* Las que no caben se descartan: se avisa cuántas entraron (Thony, 2026-12-13). */
    const fitting = files.slice(0, Math.max(0, PHOTOS_MAX - photos.length));
    if (fitting.length < files.length) {
      toast.warning(`Solo entraron ${photosLabel(fitting.length)} de ${files.length}: el máximo es ${PHOTOS_MAX}.`);
    }
    if (fitting.length > 0) {
      setUploadingCount(fitting.length);
      onAdd?.(fitting);
    }
  };

  if (photos.length === 0 && !onAdd) {
    return (
      <p className="flex items-center gap-2 py-3 text-sm text-muted-foreground">
        <ImageOff aria-hidden className="size-4" />
        {emptyText ?? "Sin fotos"}
      </p>
    );
  }

  const fileInput = <input ref={inputRef} type="file" accept="image/*" multiple hidden onChange={handleFiles} />;

  /* Ninguna todavía: un solo recuadro grande con la cámara al centro. Las miniaturas aparecen con la primera foto. */
  if (photos.length === 0) {
    return (
      <>
        <button
          type="button"
          disabled={isBusy}
          onClick={() => inputRef.current?.click()}
          className={cn(
            "flex min-h-44 w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-border px-4 py-6 text-center transition-colors outline-none hover:border-primary/40 hover:bg-primary/5 focus-visible:ring-4 focus-visible:ring-ring/30",
            isBusy && "cursor-wait",
          )}
        >
          <span className="flex size-14 items-center justify-center rounded-full bg-primary/10 text-primary">
            {isBusy ? (
              <Loader2 aria-hidden className="size-7 animate-spin motion-reduce:animate-none" />
            ) : (
              <Camera aria-hidden className="size-7" />
            )}
          </span>
          <span className="text-sm font-semibold text-foreground">{isBusy ? uploadingText(uploadingCount) : "Agregar fotos"}</span>
          {!isBusy && (
            <span className="text-xs text-muted-foreground">Toca para tomar una foto o elegirla de la galería. Hasta {PHOTOS_MAX}.</span>
          )}
        </button>
        {fileInput}
      </>
    );
  }

  return (
    <>
      <ul className="grid grid-cols-3 gap-2 sm:grid-cols-5">
        {photos.map((photo, index) => (
          <li key={photo.key} className={TILE_CLASS}>
            <button
              type="button"
              aria-label={`Ver la foto ${index + 1}`}
              onClick={() => setViewing(index)}
              className="block size-full cursor-zoom-in outline-none focus-visible:ring-4 focus-visible:ring-ring/30"
            >
              <img src={photo.src} alt="" loading="lazy" className="size-full object-cover" />
            </button>
            {onRemove && (
              <IconButton
                label={`Quitar la foto ${index + 1}`}
                size="xs"
                className="absolute top-1 right-1 rounded-full bg-card/90 shadow-elevated"
                onClick={() => onRemove(photo)}
              >
                <X />
              </IconButton>
            )}
          </li>
        ))}
        {canAdd && (
          <li>
            <button
              type="button"
              disabled={isBusy}
              onClick={() => inputRef.current?.click()}
              className={cn(
                TILE_CLASS,
                "flex w-full cursor-pointer flex-col items-center justify-center gap-1 border-dashed bg-transparent px-1 text-center text-xs font-medium text-muted-foreground transition-colors outline-none hover:bg-muted/50 hover:text-foreground focus-visible:ring-4 focus-visible:ring-ring/30",
                isBusy && "cursor-wait",
              )}
            >
              {isBusy ? (
                <Loader2 aria-hidden className="size-6 animate-spin text-primary motion-reduce:animate-none" />
              ) : (
                <Camera aria-hidden className="size-6 text-primary" />
              )}
              {isBusy ? uploadingText(uploadingCount) : "Agregar foto"}
            </button>
            {fileInput}
          </li>
        )}
      </ul>
      {onAdd && (
        <p className="mt-2 text-xs text-muted-foreground">
          {photos.length} de {PHOTOS_MAX} fotos
        </p>
      )}

      <PhotoViewer photos={photos} index={viewing} onIndexChange={setViewing} />
    </>
  );
}

interface IPhotoViewerProps {
  photos: IPhotoItem[];
  index: number | null;
  onIndexChange: (index: number | null) => void;
}

/* La foto en grande, con flechas para pasar a la anterior o la siguiente. */
export function PhotoViewer({ photos, index, onIndexChange }: IPhotoViewerProps) {
  const photo = index === null ? undefined : photos[index];
  const total = photos.length;
  const step = (direction: 1 | -1) => index !== null && onIndexChange((index + direction + total) % total);

  return (
    <Modal
      open={photo !== undefined}
      title={index === null ? "Foto" : `Foto ${index + 1} de ${total}`}
      width="lg"
      onClose={() => onIndexChange(null)}
    >
      {photo && (
        <div className="relative flex items-center justify-center">
          <img src={photo.src} alt="" className="max-h-[70vh] w-auto rounded-lg object-contain" />
          {total > 1 && (
            <>
              <IconButton
                label="Foto anterior"
                size="sm"
                className="absolute top-1/2 left-2 -translate-y-1/2 rounded-full bg-card/90 shadow-elevated"
                onClick={() => step(-1)}
              >
                <ChevronLeft />
              </IconButton>
              <IconButton
                label="Foto siguiente"
                size="sm"
                className="absolute top-1/2 right-2 -translate-y-1/2 rounded-full bg-card/90 shadow-elevated"
                onClick={() => step(1)}
              >
                <ChevronRight />
              </IconButton>
            </>
          )}
        </div>
      )}
    </Modal>
  );
}
