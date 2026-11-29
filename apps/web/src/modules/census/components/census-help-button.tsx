import WhatsAppIcon from "@/common/components/icons/whatsapp-icon";
import { CENSUS_HELP_URL } from "@/modules/public/data/social";

/**
 * Botón flotante «¿Dudas?» del formulario público: abre un chat de WhatsApp con Thony
 * (@gaia_mundo) con el mensaje ya escrito. Con el ícono de WhatsApp, para que se sepa a dónde
 * lleva (Thony, 2026-11-29).
 */
export default function CensusHelpButton() {
  return (
    <a
      href={CENSUS_HELP_URL}
      target="_blank"
      rel="noopener noreferrer"
      className="fixed right-4 bottom-4 z-40 flex h-12 items-center gap-2 rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-lg transition-transform outline-none hover:scale-105 focus-visible:ring-4 focus-visible:ring-ring/40 motion-reduce:transition-none md:right-6 md:bottom-6"
    >
      <WhatsAppIcon className="size-5" />
      ¿Dudas?
    </a>
  );
}
