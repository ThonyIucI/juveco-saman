import type { TIconButtonVariants } from "@juveco/ui/components/icon-button";
import { Copy, type LucideIcon } from "lucide-react";

import FeedbackIconButton from "@/common/components/feedback-icon-button";
import { copyToClipboard } from "@/common/utils/clipboard";

interface ICopyButtonProps {
  /**
   * Lo que se copia. Puede ser una promesa (lo que todavía viene del server, como el acceso
   * de una cuenta). `null` = todavía no se puede: no copia (quien llama ya avisó por qué).
   */
  getText: () => string | Promise<string> | null;
  /** Para el lector de pantalla y el tooltip: «Copiar correo». */
  label: string;
  /** `lg`: el de 52 px de las filas con WhatsApp al lado. */
  size?: "sm" | "lg";
  /** El ícono en reposo; por defecto, el de copiar (p. ej. `SendHorizontal` para el acceso). */
  icon?: LucideIcon;
  /** El color en reposo; al copiar pasa a `primary` con el check. */
  tone?: TIconButtonVariants["tone"];
  isBordered?: boolean;
  isFilled?: boolean;
  className?: string;
}

/**
 * Botón de copiar texto con su propia respuesta (acordado 2026-10-13): al tocarlo pasa a
 * **cargando**, después a un **check** por dos segundos y vuelve al ícono de copiar. Así no
 * hace falta un toast de «Copiado»; si algo falla, el error sí sale en un toast.
 */
export default function CopyButton({ getText, icon = Copy, ...props }: ICopyButtonProps) {
  return (
    <FeedbackIconButton
      {...props}
      icon={icon}
      doneLabel="Copiado"
      onAction={() => {
        const text = getText();
        return text === null ? null : copyToClipboard(text, null);
      }}
    />
  );
}
