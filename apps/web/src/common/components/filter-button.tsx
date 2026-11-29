import { IconButton } from "@juveco/ui/components/icon-button";
import { SlidersHorizontal } from "lucide-react";

interface IFilterButtonProps {
  /** Cuántos filtros hay puestos: se ve como globo sobre el ícono. */
  activeCount: number;
  onClick: () => void;
  /** Junto a un buscador compacto (`h-control`, 44 px): del mismo alto. */
  isCompact?: boolean;
}

/**
 * Botón de filtros al lado del buscador, como en id-pos (acordado 2026-10-13): los filtros
 * no ocupan la pantalla del listado, se abren en una modal. El globo dice cuántos hay.
 */
export default function FilterButton({ activeCount, onClick, isCompact = false }: IFilterButtonProps) {
  return (
    <IconButton
      /* El mismo alto que el buscador de la barra (`h-control-lg`, o `h-control` si es compacto). */
      size={isCompact ? "md" : "lg"}
      isBordered
      label={activeCount > 0 ? `Filtros (${activeCount} puestos)` : "Filtros"}
      onClick={onClick}
      /* Con filtros puestos, borde de marca como los selects con filtro (Thony, 2026-11-07). */
      className={activeCount > 0 ? "border-primary text-primary" : undefined}
    >
      <SlidersHorizontal className="size-5" />
      {activeCount > 0 && (
        <span className="absolute -top-1.5 -right-1.5 flex size-5 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
          {activeCount}
        </span>
      )}
    </IconButton>
  );
}
