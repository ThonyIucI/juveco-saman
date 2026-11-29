import { buttonVariants } from "@juveco/ui/components/button";
import { Skeleton } from "@juveco/ui/components/skeleton";
import { cn } from "@juveco/ui/lib/utils";
import { PHOTOS_MAX } from "@juveco/shared/photos";
import { type IDwellingAgeCounts, type IDwellingResource, ageCountLabels } from "@juveco/shared/dwellings";
import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { useEffect } from "react";

import { SectionTitle } from "@/common/components/flat-section";
import Modal from "@/common/components/modal";
import PhotoGrid from "@/common/components/photo-grid";
import DwellingStatusBadge from "@/modules/dwellings/components/dwelling-status-badge";
import { useDwellingPhotos } from "@/modules/dwellings/hooks/use-dwelling-photos";
import { dwellingPhotoUrl } from "@/modules/dwellings/services/dwelling-photo.service";
import { dwellingMapName } from "@/modules/dwellings/utils/dwelling-map";

/* De menor a mayor; «Sin fecha» al final. */
const AGE_KEYS: readonly (keyof IDwellingAgeCounts)[] = ["underFive", "children", "adults", "seniors", "unknown"];

interface ISummaryRowProps {
  label: string;
  value: number;
  /** Un desglose de la fila de arriba: con sangría y en gris. */
  isNested?: boolean;
  className?: string;
}

function SummaryRow({ label, value, isNested = false, className }: ISummaryRowProps) {
  return (
    <div className={cn("flex justify-between gap-3", isNested ? "py-1.5 pl-4" : "py-2", className)}>
      <dt className={isNested ? "text-muted-foreground" : "font-medium text-foreground"}>{label}</dt>
      <dd className="font-semibold text-foreground tabular-nums">{value}</dd>
    </div>
  );
}

interface IDwellingMapSummaryModalProps {
  dwelling: IDwellingResource | null;
  onClose: () => void;
}

/**
 * Lo que sale al tocar un pin (Thony, 2026-11-29): fotos, cuántos son por edad y si hay gestantes.
 * Solo lo que hay: una fila en cero no se muestra, así que la modal crece o se achica con el
 * contenido. Todo lo demás está en «Ver más», el detalle completo.
 */
export default function DwellingMapSummaryModal({ dwelling, onClose }: IDwellingMapSummaryModalProps) {
  /* Con `key`, cada vivienda arranca sin las fotos de la anterior. */
  return dwelling ? <SummaryModal key={dwelling.id} dwelling={dwelling} onClose={onClose} /> : null;
}

function SummaryModal({ dwelling, onClose }: { dwelling: IDwellingResource; onClose: () => void }) {
  const Photos = useDwellingPhotos();
  const hasPhotos = dwelling.photoCount > 0;

  /* Sin fotos anotadas, ni se pregunta a Drive. */
  useEffect(() => {
    if (!hasPhotos) {
      return;
    }
    const controller = new AbortController();
    Photos.handler(dwelling.id, controller.signal);
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const name = dwellingMapName(dwelling);
  const title = dwelling.familyName ? `Familia ${name}` : name;
  const ageRows = AGE_KEYS.filter((key) => dwelling.ageCounts[key] > 0);
  const isPhotosLoading = Photos.loading || Photos.photos === null;

  return (
    <Modal
      open
      title={title}
      subtitle={dwelling.familyName ? dwelling.code : undefined}
      width="sm"
      onClose={onClose}
      footer={
        <Link
          to="/viviendas/$dwellingId"
          params={{ dwellingId: dwelling.id }}
          className={buttonVariants({ size: "lg" })}
        >
          Ver más
          <ArrowRight />
        </Link>
      }
    >
      <div className="space-y-5 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <DwellingStatusBadge status={dwelling.status} />
          <span className="text-muted-foreground">{dwelling.neighborhood.name}</span>
        </div>

        {hasPhotos && (
          <section>
            <SectionTitle count={dwelling.photoCount}>Fotos</SectionTitle>
            <div className="mt-2">
              {isPhotosLoading ? (
                <div className="grid grid-cols-3 gap-2">
                  {Array.from({ length: Math.min(dwelling.photoCount, PHOTOS_MAX, 3) }, (_, index) => (
                    <Skeleton key={index} className="aspect-square w-full rounded-lg" />
                  ))}
                </div>
              ) : (
                <PhotoGrid
                  photos={(Photos.photos ?? []).map((photo) => ({
                    key: photo.id,
                    src: dwellingPhotoUrl(dwelling.id, photo.id),
                  }))}
                  emptyText="Sin fotos"
                />
              )}
            </div>
          </section>
        )}

        {dwelling.memberCount > 0 ? (
          /* Cada fila es un `div` con su `dt` y `dd`: las de edad, con sangría bajo «Integrantes». */
          <dl>
            <SummaryRow label="Integrantes" value={dwelling.memberCount} />
            {ageRows.map((key) => (
              <SummaryRow key={key} label={ageCountLabels[key]} value={dwelling.ageCounts[key]} isNested />
            ))}
            {dwelling.pregnantCount > 0 && (
              <SummaryRow label="Gestantes" value={dwelling.pregnantCount} className="mt-1 border-t border-border" />
            )}
          </dl>
        ) : (
          <p className="text-muted-foreground italic">Todavía sin integrantes</p>
        )}
      </div>
    </Modal>
  );
}
