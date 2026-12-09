import { cn } from "@juveco/ui/lib/utils";

export interface IUnderlineTabOption<TValue extends string> {
  value: TValue;
  label: string;
}

interface IUnderlineTabsProps<TValue extends string> {
  options: IUnderlineTabOption<TValue>[];
  value: TValue;
  onChange: (value: TValue) => void;
  /** Nombre del grupo para el lector de pantalla. */
  label: string;
  className?: string;
}

/**
 * Pestañas de texto con una línea debajo de la activa, como en iManager (Thony, 2026-12-09).
 * Para separar secciones de una página; para alternar dos formas de ver lo mismo va
 * `SegmentedTabs`. En celular, si no entran, se desplazan de lado.
 */
export default function UnderlineTabs<TValue extends string>({
  options,
  value,
  onChange,
  label,
  className,
}: IUnderlineTabsProps<TValue>) {
  return (
    <div
      role="tablist"
      aria-label={label}
      className={cn("flex gap-1 overflow-x-auto border-b border-border [scrollbar-width:none]", className)}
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
            /*
              La línea va dentro del botón (`after:`) y no como borde con margen negativo: el
              contenedor con desplazamiento la recortaba y no se veía cuál estaba activa.
              Activa: color primario, 600 y línea; las demás, gris y 400 (Thony, 2026-12-09).
            */
            className={cn(
              "relative shrink-0 px-4 py-3 text-sm whitespace-nowrap transition-colors duration-150 ease-out outline-none focus-visible:ring-4 focus-visible:ring-ring/30",
              "after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:rounded-full after:transition-colors",
              isActive
                ? "font-semibold text-primary after:bg-primary"
                : "font-normal text-muted-foreground after:bg-transparent hover:text-foreground",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
