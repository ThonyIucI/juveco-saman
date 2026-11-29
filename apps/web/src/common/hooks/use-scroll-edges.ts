import { type RefObject, useCallback, useEffect, useState } from "react";

/** Cuánto corre cada flecha: casi el ancho visible, para no saltarse nada. */
const SCROLL_RATIO = 0.8;
/** Margen en px para considerar que llegó al borde (evita flechas por redondeo). */
const EDGE_TOLERANCE = 2;

export interface IScrollEdges {
  canLeft: boolean;
  canRight: boolean;
}

/**
 * Si un contenedor con scroll horizontal puede ir a la izquierda o a la derecha, y `scrollBy`
 * para las flechas. Se mide al hacer scroll y al cambiar el ancho del contenedor o de su contenido.
 * `watch`: lo que cambia el contenido (vuelve a observar a los hijos).
 */
export const useScrollEdges = (ref: RefObject<HTMLElement | null>, watch?: unknown) => {
  const [edges, setEdges] = useState<IScrollEdges>({ canLeft: false, canRight: false });

  const measure = useCallback(() => {
    const scroller = ref.current;
    if (!scroller) {
      return;
    }
    const canLeft = scroller.scrollLeft > EDGE_TOLERANCE;
    const canRight = scroller.scrollLeft + scroller.clientWidth < scroller.scrollWidth - EDGE_TOLERANCE;
    setEdges((previous) =>
      previous.canLeft === canLeft && previous.canRight === canRight ? previous : { canLeft, canRight },
    );
  }, [ref]);

  useEffect(() => {
    const scroller = ref.current;
    if (!scroller) {
      return;
    }
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(scroller);
    for (const child of Array.from(scroller.children)) {
      observer.observe(child);
    }
    return () => observer.disconnect();
  }, [ref, measure, watch]);

  const scrollBy = (direction: 1 | -1) => {
    const scroller = ref.current;
    scroller?.scrollBy({ left: direction * scroller.clientWidth * SCROLL_RATIO, behavior: "smooth" });
  };

  return { edges, measure, scrollBy };
};
