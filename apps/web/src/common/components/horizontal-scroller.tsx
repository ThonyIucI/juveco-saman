import { IconButton } from "@juveco/ui/components/icon-button";
import { cn } from "@juveco/ui/lib/utils";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { type ReactNode, useRef } from "react";

import { useScrollEdges } from "@/common/hooks/use-scroll-edges";

/*
  Las flechas flotan con la sombra de lo elevado (la misma de la pestaña del menú lateral):
  sin ella se veían como íconos sueltos (Thony, 2026-11-06).
*/
export const SCROLL_ARROW_CLASS = "hidden rounded-full bg-card shadow-elevated sm:flex";

interface IHorizontalScrollerProps {
  children: ReactNode;
  /** Para el lector de pantalla («Servicio», «Mes en que finaliza»). */
  label: string;
  /** El rol de la fila: `radiogroup` si sus hijos se eligen. */
  role?: string;
  previousLabel?: string;
  nextLabel?: string;
  /** Clases de la fila (el `gap`, el padding). */
  className?: string;
}

/**
 * Una fila con **scroll horizontal**, sin barra visible (Thony, 2026-11-06: funciona, pero
 * no se ve bien) y, en escritorio, con **flechas a los lados** cuando no entra todo. En
 * celular se desliza con el dedo. La usan los servicios del catálogo y los meses del
 * periodo de alquiler.
 */
export default function HorizontalScroller({
  children,
  label,
  role,
  previousLabel = "Ver anteriores",
  nextLabel = "Ver más",
  className,
}: IHorizontalScrollerProps) {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const { edges, measure, scrollBy } = useScrollEdges(scrollerRef, children);

  return (
    <div className="flex min-w-0 items-center gap-1.5">
      {edges.canLeft && (
        <IconButton label={previousLabel} size="xs" className={SCROLL_ARROW_CLASS} onClick={() => scrollBy(-1)}>
          <ChevronLeft />
        </IconButton>
      )}
      <div
        ref={scrollerRef}
        role={role}
        aria-label={label}
        onScroll={measure}
        className={cn("-mx-1 flex min-w-0 flex-1 overflow-x-auto px-1 py-1 scrollbar-none", className)}
      >
        {children}
      </div>
      {edges.canRight && (
        <IconButton label={nextLabel} size="xs" className={SCROLL_ARROW_CLASS} onClick={() => scrollBy(1)}>
          <ChevronRight />
        </IconButton>
      )}
    </div>
  );
}
