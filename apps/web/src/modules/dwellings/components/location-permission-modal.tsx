import { Button } from "@juveco/ui/components/button";
import { LocateFixed, MapPin, ShieldCheck } from "lucide-react";

import Modal from "@/common/components/modal";

interface ILocationPermissionModalProps {
  open: boolean;
  onAllow: () => void;
  onClose: () => void;
}

/**
 * Antes de que el navegador pida la ubicación, esta explicación con el estilo de la app: el aviso
 * del navegador no se puede cambiar (cada uno lo dibuja a su manera), pero sí prepararlo. Así la
 * gente sabe para qué es y qué tocar cuando aparezca. Solo sale si el permiso aún no se decidió.
 */
export default function LocationPermissionModal({ open, onAllow, onClose }: ILocationPermissionModalProps) {
  return (
    <Modal
      open={open}
      title="¿Usamos tu ubicación?"
      width="sm"
      onClose={onClose}
      footer={
        <>
          <Button type="button" variant="outline" onClick={onClose}>
            Ahora no
          </Button>
          <Button type="button" onClick={onAllow}>
            <LocateFixed />
            Usar mi ubicación
          </Button>
        </>
      }
    >
      <div className="space-y-4 text-sm">
        <div className="flex flex-col items-center gap-2 text-center">
          <span className="flex size-14 items-center justify-center rounded-full bg-primary/10 text-primary">
            <MapPin aria-hidden className="size-7" />
          </span>
          <p className="text-base text-foreground">Así ponemos el pin en la casa sin que tengas que buscarla en el mapa.</p>
        </div>
        <ol className="space-y-2 rounded-lg bg-muted px-4 py-3 text-foreground">
          <li>
            <span className="font-semibold">1.</span> Toca «Usar mi ubicación».
          </li>
          <li>
            <span className="font-semibold">2.</span> Tu navegador te preguntará: elige <span className="font-semibold">«Permitir»</span>.
          </li>
        </ol>
        <p className="flex items-start gap-2 text-muted-foreground">
          <ShieldCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-success" />
          Solo se guarda el punto de la casa. Si prefieres, toca «Ahora no» y pon el pin a mano.
        </p>
      </div>
    </Modal>
  );
}
