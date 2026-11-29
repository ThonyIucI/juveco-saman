import { cn } from "@juveco/ui/lib/utils";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

/* Título de sección sin caja: mayúsculas chicas y grises. Igual en revisión y detalle de vivienda. */
export const SECTION_TITLE_CLASS = "font-heading text-sm font-semibold tracking-wide text-muted-foreground uppercase";

interface ISectionTitleProps {
  children: ReactNode;
  /** El número en burbuja al lado del título (p. ej. cuántos integrantes). */
  count?: number;
  /** A la derecha: «Ver en mapa», editar… */
  action?: ReactNode;
}

/** El contador gris en burbuja: cuántos hay. */
export function CountBadge({ count }: { count: number }) {
  return (
    <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-muted px-1.5 text-xs font-semibold text-foreground tabular-nums">
      {count}
    </span>
  );
}

/** «INTEGRANTES (2)» con su acción a la derecha. */
export function SectionTitle({ children, count, action }: ISectionTitleProps) {
  return (
    <div className="flex min-h-9 items-center justify-between gap-2">
      <h2 className={cn(SECTION_TITLE_CLASS, "flex items-center gap-2")}>
        {children}
        {count !== undefined && <CountBadge count={count} />}
      </h2>
      {action}
    </div>
  );
}

interface IDataRowProps {
  icon: LucideIcon;
  label: string;
  children: ReactNode;
}

/** Una fila «ícono · etiqueta … valor a la derecha». Van dentro de un `divide-y` para separarse por línea. */
export function DataRow({ icon: Icon, label, children }: IDataRowProps) {
  return (
    <div className="flex min-h-12 items-center justify-between gap-3 py-2">
      <span className="flex items-center gap-2.5 text-sm text-muted-foreground">
        <Icon aria-hidden className="size-4.5 shrink-0" />
        {label}
      </span>
      <span className="min-w-0 text-right text-sm font-medium wrap-break-word text-foreground">{children}</span>
    </div>
  );
}

/** El dato que falta, en gris e itálica: «Sin medidor». */
export const MissingValue = ({ children }: { children: string }) => (
  <span className="font-normal text-muted-foreground italic">{children}</span>
);

interface IGroupBlockProps {
  /** Hay más de un grupo: recién ahí se separa con línea y nombre. */
  isGrouped: boolean;
  label: ReactNode;
  action?: ReactNode;
  children: ReactNode;
}

/**
 * Un grupo dentro de una sección (p. ej. una familia). Con un solo grupo no se marca nada; con dos o
 * más, cada uno empieza con una línea divisoria y su nombre. Nunca una caja dentro de otra.
 */
export function GroupBlock({ isGrouped, label, action, children }: IGroupBlockProps) {
  if (!isGrouped) {
    return <>{children}</>;
  }
  return (
    <div className="mt-4 border-t-2 border-border pt-3 first:mt-0">
      <div className="mb-3 flex min-h-8 items-center justify-between gap-2">
        <p className="flex min-w-0 items-center gap-2 text-sm font-semibold text-foreground">{label}</p>
        {action}
      </div>
      {children}
    </div>
  );
}
