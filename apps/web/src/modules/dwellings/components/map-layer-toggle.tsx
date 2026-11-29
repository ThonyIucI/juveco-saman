import { cn } from "@juveco/ui/lib/utils";

import { LAYER_OPTIONS, type TMapLayer } from "@/modules/dwellings/utils/map-layers";

interface IMapLayerToggleProps {
  value: TMapLayer;
  onChange: (layer: TMapLayer) => void;
  className?: string;
}

/** «Calles | Satélite» sobre un mapa de viviendas. */
export default function MapLayerToggle({ value, onChange, className }: IMapLayerToggleProps) {
  return (
    <div role="group" aria-label="Tipo de mapa" className={cn("inline-flex gap-0.5 rounded-lg bg-muted p-0.5", className)}>
      {LAYER_OPTIONS.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
          className={cn(
            "h-9 rounded-md px-3 text-sm font-medium text-muted-foreground transition-colors outline-none focus-visible:ring-4 focus-visible:ring-ring/30",
            value === option.value && "bg-card text-foreground shadow-sm",
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
