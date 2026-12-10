import { Button } from "@juveco/ui/components/button";
import { Skeleton } from "@juveco/ui/components/skeleton";
import type { IPhotoResource } from "@juveco/shared/photos";
import { Check, Copy, Download, Loader2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import FeedbackIconButton from "@/common/components/feedback-icon-button";
import { PhotoViewer } from "@/common/components/photo-grid";
import { copyImageFromUrl, downloadImageFromUrl, downloadImagesInOrder } from "@/common/utils/image-files";

interface ICensusEvidenceProps {
  /** La dirección de cada foto: de la vivienda o de la solicitud. */
  photoUrlOf: (photoId: string) => string;
  /** «Vivienda» o «Solicitud», delante del código en la hoja impresa. */
  codeLabel: string;
  /** «SR-0001» o «S-4F2A9C»: va en el nombre de cada archivo descargado. */
  dwellingCode: string;
  /** Cuántas tiene, para el esqueleto mientras llegan. */
  photoCount: number;
  /** `undefined` mientras se cargan. */
  photos: IPhotoResource[] | undefined;
}

const fileBaseName = (code: string, index: number) => `${code} evidencia ${index + 1}`;

/** Cuánto se ve «Descargado» con el check en «Descargar todo», como el de cada foto. */
const DONE_MS = 2000;

type TDownloadAllState = "idle" | "working" | "done";

/**
 * Las evidencias (fotos) de la vivienda en la ficha (Thony, 2026-12-01): salen también impresas.
 * En pantalla, tocar una la abre en grande; cada una tiene copiar y descargar, y «Descargar todo»
 * baja todas una por una, cada una como su propio archivo (sin .zip). Sin fotos, no sale.
 */
export default function CensusEvidence({
  photoUrlOf,
  codeLabel,
  dwellingCode,
  photoCount,
  photos,
}: ICensusEvidenceProps) {
  const [viewing, setViewing] = useState<number | null>(null);
  const [downloadAllState, setDownloadAllState] = useState<TDownloadAllState>("idle");
  const doneTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (doneTimerRef.current) {
        clearTimeout(doneTimerRef.current);
      }
    },
    [],
  );

  if (photoCount === 0 || photos?.length === 0) {
    return null;
  }

  const items = (photos ?? []).map((photo, index) => ({
    key: photo.id,
    src: photoUrlOf(photo.id),
    baseName: fileBaseName(dwellingCode, index),
  }));

  /* El check del botón dice que salió; solo los errores van en un toast. */
  const copy = async (src: string): Promise<boolean> => {
    const failure = await copyImageFromUrl(src);
    if (failure) {
      toast.error(`No se pudo copiar la imagen: ${failure}. Descárgala con el otro botón.`);
      return false;
    }
    return true;
  };

  const download = async (src: string, baseName: string): Promise<boolean> => {
    try {
      await downloadImageFromUrl(src, baseName);
      return true;
    } catch {
      toast.error("No se pudo descargar la imagen. Intenta de nuevo.");
      return false;
    }
  };

  const downloadAll = async () => {
    if (downloadAllState !== "idle") {
      return;
    }
    setDownloadAllState("working");
    const downloaded = await downloadImagesInOrder(items.map(({ src, baseName }) => ({ url: src, baseName })));
    if (downloaded < items.length) {
      setDownloadAllState("idle");
      toast.error(`Se descargaron ${downloaded} de ${items.length} evidencias. Descarga las que faltan una por una.`);
      return;
    }
    setDownloadAllState("done");
    doneTimerRef.current = setTimeout(() => setDownloadAllState("idle"), DONE_MS);
  };

  const DownloadAllIcon = { idle: Download, working: Loader2, done: Check }[downloadAllState];

  return (
    <div className="census-evidence mt-4">
      {/*
        Impresas, todas juntas en una hoja aparte (Thony, 2026-12-09): 3 por fila, hasta 5 por
        vivienda. La grilla de miniaturas con sus botones queda solo en pantalla.
      */}
      {photos && (
        <div className="census-evidence-page hidden print:block">
          <p className="mb-2 flex gap-4 text-xs">
            <span>
              {`${codeLabel}: `}
              <span className="font-bold">{dwellingCode}</span>
            </span>
            <span className="font-bold">{`EVIDENCIAS (${items.length})`}</span>
          </p>
          <ul className="census-evidence-grid">
            {items.map((item, index) => (
              <li key={item.key} className="census-evidence-cell">
                <img src={item.src} alt={`Evidencia ${index + 1}`} loading="eager" className="census-evidence-image" />
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mb-2 flex items-center justify-between gap-3 print:hidden">
        <h3 className="font-bold underline">{`EVIDENCIAS (${photos?.length ?? photoCount})`}</h3>
        {photos && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className={downloadAllState === "done" ? "text-primary print:hidden" : "print:hidden"}
            aria-busy={downloadAllState === "working"}
            onClick={() => void downloadAll()}
          >
            <DownloadAllIcon className={downloadAllState === "working" ? "animate-spin motion-reduce:animate-none" : undefined} />
            {{ idle: "Descargar todo", working: "Descargando…", done: "Descargado" }[downloadAllState]}
          </Button>
        )}
      </div>

      <ul className="grid grid-cols-4 gap-2 print:hidden">
        {photos
          ? items.map((item, index) => (
              <li key={item.key} className="relative h-40 overflow-hidden rounded-sm border border-neutral-300 break-inside-avoid">
                <button
                  type="button"
                  aria-label={`Ver la evidencia ${index + 1}`}
                  onClick={() => setViewing(index)}
                  className="block size-full cursor-zoom-in outline-none focus-visible:ring-4 focus-visible:ring-ring/30"
                >
                  {/* Sin carga diferida: al imprimir tienen que estar todas. */}
                  <img src={item.src} alt="" loading="eager" className="size-full object-cover" />
                </button>
                <div className="absolute right-1 bottom-1 flex gap-1 print:hidden">
                  <FeedbackIconButton
                    label={`Copiar la evidencia ${index + 1}`}
                    doneLabel="Copiada"
                    icon={Copy}
                    size="xs"
                    className="bg-card/90 shadow-elevated"
                    onAction={() => copy(item.src)}
                  />
                  <FeedbackIconButton
                    label={`Descargar la evidencia ${index + 1}`}
                    doneLabel="Descargada"
                    icon={Download}
                    size="xs"
                    className="bg-card/90 shadow-elevated"
                    onAction={() => download(item.src, item.baseName)}
                  />
                </div>
              </li>
            ))
          : Array.from({ length: photoCount }, (_, index) => (
              <li key={index}>
                <Skeleton className="h-40 w-full rounded-sm" />
              </li>
            ))}
      </ul>

      <PhotoViewer photos={items} index={viewing} onIndexChange={setViewing} />
    </div>
  );
}
