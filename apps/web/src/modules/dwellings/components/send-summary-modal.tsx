import { Badge } from "@juveco/ui/components/badge";
import { Button } from "@juveco/ui/components/button";
import { cn } from "@juveco/ui/lib/utils";
import type { IDwellingDetailResource } from "@juveco/shared/dwellings";
import { formatInternationalPhone, whatsAppUrl } from "@juveco/shared/phones";
import { Loader2, Phone, Share2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import HorizontalScroller from "@/common/components/horizontal-scroller";
import Modal from "@/common/components/modal";
import DwellingSummaryCard from "@/modules/dwellings/components/dwelling-summary-card";
import { captureImage, openChat, shareImage } from "@/modules/dwellings/utils/share-image";
import {
  type ISummaryRecipient,
  otherRecipientsOf,
  summaryMessageOf,
  summaryRecipientsOf,
} from "@/modules/dwellings/utils/summary-recipients";

interface ISendSummaryModalProps {
  open: boolean;
  dwelling: IDwellingDetailResource | null;
  /** Si ya tiene fotos; sin ellas, el mensaje las pide. */
  hasPhotos: boolean;
  /** Se abrió sola al aprobar la solicitud: el texto lo dice. */
  isAfterApprove?: boolean;
  onClose: () => void;
}

/* Con el motivo de por qué no copió, el aviso dura más: hay que alcanzar a leerlo. */
const FAILURE_TOAST_MS = 15_000;

const RESULT_MESSAGES = {
  copied: "Imagen copiada. Pégala en el chat de WhatsApp con Ctrl+V.",
  downloaded: "Imagen descargada. Arrástrala al chat de WhatsApp o adjúntala con el clip.",
} as const;

/* Armar la imagen apenas se ve la tarjeta (con sus letras ya cargadas), para compartir sin esperar al clic. */
const usePreparedImage = (node: HTMLDivElement | null, dwelling: IDwellingDetailResource | null, open: boolean) => {
  const [image, setImage] = useState<Blob | null>(null);
  useEffect(() => {
    setImage(null);
    if (!open || !node || !dwelling) {
      return;
    }
    let isCurrent = true;
    document.fonts.ready
      .then(() => captureImage(node))
      .then((blob) => isCurrent && setImage(blob))
      .catch(() => isCurrent && toast.error("No se pudo preparar la imagen. Cierra y vuelve a intentarlo."));
    return () => {
      isCurrent = false;
    };
  }, [node, dwelling, open]);
  return image;
};

const phoneText = (recipient: ISummaryRecipient): string =>
  formatInternationalPhone(recipient.phone.countryPrefix, recipient.phone.number);

/* El nombre con sus papeles en la misma línea (si no entran, bajan); el celular debajo, con su ícono. */
function RecipientText({ recipient }: { recipient: ISummaryRecipient }) {
  return (
    <span className="min-w-0 flex-1">
      <span className="flex flex-wrap items-center gap-1.5">
        <span className="font-medium text-foreground">{recipient.name}</span>
        {recipient.roles.map((role) => (
          <Badge key={role}>{role}</Badge>
        ))}
      </span>
      <span className="mt-0.5 flex items-center gap-1.5 text-muted-foreground">
        <Phone aria-label="Celular" className="size-3.5 shrink-0" />
        {phoneText(recipient)}
      </span>
    </span>
  );
}

interface IOtherRecipientsProps {
  recipients: ISummaryRecipient[];
  selectedKey: string | null;
  onSelect: (key: string) => void;
}

/* «Ver más contactos»: el resto de personas con celular, en una fila que se desliza. */
function OtherRecipients({ recipients, selectedKey, onSelect }: IOtherRecipientsProps) {
  return (
    <HorizontalScroller label="Más contactos" role="radiogroup" className="gap-2">
      {recipients.map((recipient) => {
        const isSelected = recipient.key === selectedKey;
        return (
          <button
            key={recipient.key}
            type="button"
            role="radio"
            aria-checked={isSelected}
            onClick={() => onSelect(recipient.key)}
            className={cn(
              "flex w-60 shrink-0 rounded-lg border px-3 py-2.5 text-left text-sm transition-colors",
              isSelected ? "border-primary bg-primary/5" : "border-border hover:bg-muted",
            )}
          >
            <RecipientText recipient={recipient} />
          </button>
        );
      })}
    </HorizontalScroller>
  );
}

/**
 * «Compartir resumen» (Thony, 2026-11-30): la vivienda como imagen, ordenada como el resumen de la
 * encuesta, con un texto que saluda, pide confirmar cuántos viven y, si no hay fotos, las pide. En
 * el celular abre el menú de compartir; en la computadora copia la imagen y abre el chat de la
 * persona elegida con el texto ya escrito. Primero quien llenó la encuesta, porque hay jefes cuyo
 * número no tiene WhatsApp; si ninguno sirve, «Ver más contactos».
 */
export default function SendSummaryModal({
  open,
  dwelling,
  hasPhotos,
  isAfterApprove = false,
  onClose,
}: ISendSummaryModalProps) {
  const [cardNode, setCardNode] = useState<HTMLDivElement | null>(null);
  const image = usePreparedImage(cardNode, dwelling, open);
  const [isSharing, setIsSharing] = useState(false);

  const recipients = dwelling ? summaryRecipientsOf(dwelling) : [];
  const others = dwelling ? otherRecipientsOf(dwelling, recipients) : [];
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [isShowingOthers, setIsShowingOthers] = useState(false);
  const selected =
    [...recipients, ...others].find((recipient) => recipient.key === selectedKey) ?? recipients[0] ?? null;
  const message = dwelling ? summaryMessageOf(selected?.name ?? null, dwelling.memberCount, hasPhotos) : "";

  /* Cada vez que abre: la primera opción marcada y los demás contactos guardados. */
  useEffect(() => {
    if (open) {
      setSelectedKey(null);
      setIsShowingOthers(false);
    }
  }, [open]);

  /* Los botones nunca se apagan: mientras se prepara o comparte, un clic más no hace nada. */
  const share = async () => {
    if (!dwelling || !image || isSharing) {
      return;
    }
    setIsSharing(true);
    try {
      const chatUrl = selected
        ? `${whatsAppUrl(selected.phone.countryPrefix, selected.phone.number)}?text=${encodeURIComponent(message)}`
        : null;
      const { result, isChatBlocked, copyFailure } = await shareImage(image, `${dwelling.code}.png`, message, chatUrl);
      if (result === "copied" || result === "downloaded") {
        /* Si el navegador bloqueó la pestaña, el aviso la ofrece con un clic nuevo (ese sí lo deja). */
        toast.success(RESULT_MESSAGES[result], {
          /* Si no copió, el motivo a la vista: así se sabe qué pasa en ese navegador. */
          description: copyFailure ? `No se pudo copiar: ${copyFailure}.` : undefined,
          duration: isChatBlocked ? Infinity : copyFailure ? FAILURE_TOAST_MS : undefined,
          action: isChatBlocked && chatUrl ? { label: "Abrir chat", onClick: () => openChat(chatUrl) } : undefined,
        });
      }
      if (result !== "cancelled") {
        onClose();
      }
    } catch {
      toast.error("No se pudo compartir la imagen.");
    } finally {
      setIsSharing(false);
    }
  };

  const description = isAfterApprove
    ? `La vivienda quedó registrada como ${dwelling?.code ?? ""}. Envíale a la familia una copia de sus datos.`
    : "Envíale a la familia una copia de sus datos como imagen.";

  return (
    <Modal
      open={open}
      title="Compartir resumen"
      description={description}
      width="md"
      onClose={onClose}
      footer={
        <Button className="w-full sm:w-auto" onClick={share}>
          {image && !isSharing ? <Share2 /> : <Loader2 className="animate-spin motion-reduce:animate-none" />}
          {image ? "Compartir imagen" : "Preparando imagen…"}
        </Button>
      }
    >
      <div className="space-y-4">
        <fieldset>
          <legend className="text-sm font-semibold text-foreground">¿A quién se lo envías?</legend>
          {recipients.length > 0 ? (
            <div className="mt-2 divide-y divide-border">
              {recipients.map((recipient) => (
                <label key={recipient.key} className="flex cursor-pointer items-start gap-2.5 py-2.5 text-sm">
                  <input
                    type="radio"
                    name="summary-recipient"
                    className="mt-0.5 size-4 accent-primary"
                    checked={selected?.key === recipient.key}
                    onChange={() => setSelectedKey(recipient.key)}
                  />
                  <RecipientText recipient={recipient} />
                </label>
              ))}
            </div>
          ) : (
            <p className="mt-1 text-sm text-muted-foreground">
              Ni quien llenó la encuesta ni el jefe(a) tienen celular registrado.
            </p>
          )}

          {others.length > 0 &&
            (isShowingOthers ? (
              <div className="mt-2">
                <OtherRecipients recipients={others} selectedKey={selected?.key ?? null} onSelect={setSelectedKey} />
              </div>
            ) : (
              <Button variant="link" className="mt-1 h-auto px-0" onClick={() => setIsShowingOthers(true)}>
                Ver más contactos ({others.length})
              </Button>
            ))}
        </fieldset>

        {dwelling && (
          <>
            <div>
              <p className="text-sm font-semibold text-foreground">Mensaje</p>
              <p className="mt-2 rounded-lg bg-muted px-3 py-2.5 text-sm whitespace-pre-line text-foreground">{message}</p>
            </div>

            <div>
              <p className="text-sm font-semibold text-foreground">Imagen</p>
              {/* Lo que se ve es lo que se envía. */}
              <div className="mt-2 max-h-80 overflow-y-auto rounded-lg border border-border">
                <DwellingSummaryCard dwelling={dwelling} ref={setCardNode} />
              </div>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
