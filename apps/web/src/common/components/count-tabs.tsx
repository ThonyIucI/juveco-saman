import { cn } from "@juveco/ui/lib/utils";

import HorizontalScroller from "@/common/components/horizontal-scroller";

export interface ICountTabOption<TValue extends string> {
  value: TValue;
  label: string;
  /** Cuántos hay en ese tab: va al lado del texto, en un globo gris. */
  count: number;
}

interface ICountTabsProps<TValue extends string> {
  options: ICountTabOption<TValue>[];
  value: TValue;
  onChange: (value: TValue) => void;
  /** Nombre del grupo para el lector de pantalla. */
  label: string;
  /** El alto lo pone quien lo usa (`h-control`, `h-control-lg`): los tabs lo llenan. */
  className?: string;
}

/**
 * Tabs subrayados con contador (Thony, 2026-11-11): el activo en el color de marca con su
 * raya debajo; los demás en gris sobre una línea fina. El contador reemplaza al «N de M» de
 * encima del listado.
 *
 * Si no entran, se desplazan de lado (`HorizontalScroller`, Thony 2026-12-08): antes
 * ensanchaban la página en celular y la descuadraban.
 */
export default function CountTabs<TValue extends string>({
  options,
  value,
  onChange,
  label,
  className,
}: ICountTabsProps<TValue>) {
  return (
    /* `grid-cols-1` (minmax(0, 1fr)): la fila ocupa el ancho que hay y nunca más; lo que sobra, se desliza. */
    <div className={cn("grid h-control min-w-0 grid-cols-1", className)}>
      {/*
        La línea gris es una sombra interior y no un borde: con el scroll, la raya del activo
        (`-mb-px` sobre el borde) quedaba recortada.
      */}
      <HorizontalScroller
        role="tablist"
        label={label}
        previousLabel="Ver tabs anteriores"
        nextLabel="Ver más tabs"
        className="mx-0 h-full px-0 py-0 shadow-[inset_0_-1px_0_var(--color-border)]"
      >
        {options.map((option) => {
        const isActive = option.value === value;

        return (
          <button
            key={option.value}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(option.value)}
            className={cn(
              /* La raya del activo se pinta encima de la línea gris del grupo. */
              "flex h-full flex-1 shrink-0 cursor-pointer items-center justify-center gap-2 border-b-2 px-3 text-sm whitespace-nowrap transition-colors duration-150 ease-out outline-none focus-visible:bg-muted",
              isActive
                ? "border-primary font-semibold text-primary"
                : "border-transparent font-medium text-muted-foreground hover:text-foreground",
            )}
          >
            {option.label}
            <span
              className={cn(
                "inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-muted px-1.5 text-xs leading-none font-semibold tabular-nums",
                isActive ? "text-foreground" : "text-muted-foreground",
              )}
            >
              {option.count}
            </span>
          </button>
        );
        })}
      </HorizontalScroller>
    </div>
  );
}
