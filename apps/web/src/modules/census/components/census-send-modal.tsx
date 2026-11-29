import { Button } from "@juveco/ui/components/button";
import { Eye, Loader2, Send } from "lucide-react";
import { useEffect, useState } from "react";

import Modal from "@/common/components/modal";
import CensusSummary from "@/modules/census/components/census-summary";
import type { ICensusDraft } from "@/modules/census/utils/census-draft";

interface ICensusSendModalProps {
  open: boolean;
  draft: ICensusDraft;
  /** Las miniaturas de las fotos elegidas (URL locales). */
  photoUrls: string[];
  submitterLabel: string | null;
  isSending: boolean;
  onSend: () => void;
  onClose: () => void;
}

/**
 * Antes de enviar: «Ver resumen» (todo lo escrito, corto y claro) o «Enviar directamente».
 * Para corregir algo, se cierra con la ✕ y se vuelve al paso.
 */
export default function CensusSendModal({
  open,
  draft,
  photoUrls,
  submitterLabel,
  isSending,
  onSend,
  onClose,
}: ICensusSendModalProps) {
  const [isPreview, setIsPreview] = useState(false);

  useEffect(() => {
    if (open) {
      setIsPreview(false);
    }
  }, [open]);

  const sendButton = (label: string) => (
    <Button type="button" className="min-w-32" disabled={isSending} onClick={onSend}>
      {isSending ? <Loader2 className="animate-spin" /> : <Send />}
      {label}
    </Button>
  );

  return (
    <Modal
      open={open}
      title={isPreview ? "Resumen del registro" : "¿Listo para enviar?"}
      width={isPreview ? "lg" : "sm"}
      onClose={onClose}
      footer={
        isPreview ? (
          sendButton("Enviar")
        ) : (
          <>
            <Button type="button" variant="outline" onClick={() => setIsPreview(true)}>
              <Eye />
              Ver resumen
            </Button>
            {sendButton("Enviar")}
          </>
        )
      }
    >
      {isPreview ? (
        <CensusSummary draft={draft} photoUrls={photoUrls} submitterLabel={submitterLabel} />
      ) : (
        <p className="text-sm text-muted-foreground">
          Puedes revisar un resumen de todo lo que escribiste antes de enviarlo, o enviarlo de una vez. Si algo está mal,
          cierra esta ventana y corrígelo.
        </p>
      )}
    </Modal>
  );
}
