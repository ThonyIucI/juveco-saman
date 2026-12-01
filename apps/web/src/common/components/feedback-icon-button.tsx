import { IconButton, type TIconButtonVariants } from "@juveco/ui/components/icon-button";
import { cn } from "@juveco/ui/lib/utils";
import { Check, Loader2, type LucideIcon } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { type MouseEvent, useEffect, useRef, useState } from "react";

import { EASE_OUT } from "@/common/constants/motion";

/** Cuánto se ve el check antes de volver al ícono. */
const DONE_MS = 2000;
/* El «cargando» se ve al menos esto: si la acción es instantánea, igual se nota que pasó algo. */
const MIN_WORKING_MS = 350;

type TFeedbackState = "idle" | "working" | "done";

interface IFeedbackIconButtonProps {
  /** Para el lector de pantalla y el tooltip: «Copiar correo», «Descargar la evidencia 1». */
  label: string;
  /** Lo que dice mientras se ve el check: «Copiado», «Descargado». */
  doneLabel: string;
  icon: LucideIcon;
  /**
   * La acción: `true` si salió bien (muestra el check), `false` si no (vuelve al ícono; el error lo
   * avisa la acción). `null` = no se hace nada. Se llama en el mismo toque, sin esperas antes: copiar
   * al portapapeles lo necesita.
   */
  onAction: () => Promise<boolean> | null;
  size?: "xs" | "sm" | "lg";
  /** El color en reposo; con el check pasa a `primary`. */
  tone?: TIconButtonVariants["tone"];
  isBordered?: boolean;
  isFilled?: boolean;
  className?: string;
}

/**
 * Botón de ícono con su propia respuesta (acordado 2026-10-13 para copiar; 2026-12-01 también
 * para descargar): al tocarlo pasa a **cargando**, después a un **check** por dos segundos y
 * vuelve a su ícono. Nunca se desactiva: mientras trabaja o muestra el check, otro toque no hace nada.
 */
export default function FeedbackIconButton({
  label,
  doneLabel,
  icon,
  onAction,
  size = "sm",
  tone = "neutral",
  isBordered = false,
  isFilled = false,
  className,
}: IFeedbackIconButtonProps) {
  const prefersReducedMotion = useReducedMotion();
  const [state, setState] = useState<TFeedbackState>("idle");
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isMountedRef = useRef(true);

  useEffect(
    () => () => {
      isMountedRef.current = false;
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    },
    [],
  );

  const handleClick = async (event: MouseEvent<HTMLButtonElement>) => {
    /* No abre la fila, la card o la foto que lo contiene. */
    event.stopPropagation();
    if (state !== "idle") {
      return;
    }
    const action = onAction();
    if (action === null) {
      return;
    }

    setState("working");
    const [isDone] = await Promise.all([action, new Promise((resolve) => setTimeout(resolve, MIN_WORKING_MS))]);
    if (!isMountedRef.current) {
      return;
    }
    if (!isDone) {
      setState("idle");
      return;
    }
    setState("done");
    timerRef.current = setTimeout(() => setState("idle"), DONE_MS);
  };

  const Icon = { idle: icon, working: Loader2, done: Check }[state];

  return (
    <IconButton
      label={label}
      size={size}
      tone={state === "done" ? "primary" : tone}
      isBordered={isBordered}
      isFilled={isFilled}
      aria-label={state === "done" ? doneLabel : label}
      aria-busy={state === "working"}
      className={className}
      onClick={handleClick}
    >
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={state}
          className="flex"
          initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, transform: "scale(0.5)" }}
          animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, transform: "scale(1)" }}
          exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, transform: "scale(0.5)" }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.16, ease: EASE_OUT }}
        >
          <Icon
            className={cn(
              size === "lg" ? "size-6" : "size-4",
              state === "working" && "animate-spin motion-reduce:animate-none",
            )}
          />
        </motion.span>
      </AnimatePresence>
    </IconButton>
  );
}
