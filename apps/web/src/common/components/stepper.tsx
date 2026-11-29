import { cn } from "@juveco/ui/lib/utils";
import { Check } from "lucide-react";

interface IStepperProps {
  steps: readonly { title: string }[];
  current: number;
  /** Tocar un paso salta a él; sin esto, los pasos solo se muestran. */
  onStepClick?: (index: number) => void;
}

/**
 * Pasos numerados de un formulario (1, 2, 3), unidos por una línea, con su nombre debajo
 * siempre, también en celular, para saber en cuál se está. Solo el actual va en el color de
 * marca (Thony, 2026-11-29); los ya hechos llevan ✓ en gris.
 */
export default function Stepper({ steps, current, onStepClick }: IStepperProps) {
  return (
    <ol className="flex items-start">
      {steps.map((step, index) => {
        const isDone = index < current;
        const isCurrent = index === current;
        return (
          <li key={step.title} className="relative flex flex-1 flex-col items-center gap-1.5">
            {index > 0 && (
              <span aria-hidden className="absolute top-4 right-1/2 h-0.5 w-full -translate-y-1/2 bg-border" />
            )}
            <button
              type="button"
              disabled={!onStepClick}
              aria-current={isCurrent ? "step" : undefined}
              aria-label={`Paso ${index + 1}: ${step.title}`}
              onClick={() => onStepClick?.(index)}
              className={cn(
                "relative z-10 flex size-8 items-center justify-center rounded-full border-2 text-sm font-semibold transition-colors outline-none focus-visible:ring-4 focus-visible:ring-ring/30",
                onStepClick ? "cursor-pointer" : "cursor-default",
                isCurrent && "border-primary bg-primary text-primary-foreground",
                isDone && "border-border bg-card text-foreground",
                !isCurrent && !isDone && "border-border bg-card text-muted-foreground",
              )}
            >
              {isDone ? <Check className="size-4" /> : index + 1}
            </button>
            <span
              className={cn(
                "px-0.5 text-center text-xs leading-tight",
                isCurrent ? "font-semibold text-primary dark:text-blue-400" : "text-muted-foreground",
              )}
            >
              {step.title}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
