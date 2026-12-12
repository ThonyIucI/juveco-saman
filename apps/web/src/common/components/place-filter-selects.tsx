import { Label } from "@juveco/ui/components/label";
import { cn } from "@juveco/ui/lib/utils";
import {
  hasNeighborhoods,
  isKnownPopulatedCenter,
  neighborhoodLabelOf,
  neighborhoodsOf,
} from "@juveco/shared/neighborhoods";
import { useId } from "react";

import NeighborhoodBadge from "@/common/components/neighborhood-badge";
import Select, { type IOption } from "@/common/components/select";
import {
  allowedPopulatedCenters,
  canChooseAllPopulatedCenters,
  setActivePopulatedCenter,
  useActivePopulatedCenter,
} from "@/common/hooks/use-active-populated-center";

const ALL_VALUE = "ALL";
const ALL_PLACEHOLDER = "Todos";
/* Solo los pueblos de quien entró (Thony, 2026-12-10). */
const populatedCenterOptionsOf = (): IOption[] => [
  ...(canChooseAllPopulatedCenters() ? [{ value: ALL_VALUE, label: "Todos los pueblos" }] : []),
  ...allowedPopulatedCenters().map((center) => ({ value: center.id, label: center.name })),
];

interface IPlaceFilterSelectsProps {
  /** El barrio filtrado; `""` es todos. */
  neighborhoodId: string;
  onNeighborhoodChange: (neighborhoodId: string) => void;
  /**
   * En el encabezado de escritorio (Thony, 2026-11-30: ahorra espacio): en fila, alineados a la
   * derecha y sin etiqueta visible (el placeholder dice qué es). En celular, con etiqueta, debajo.
   */
  isInline?: boolean;
  className?: string;
}

/**
 * Pueblo y barrio como selects a la vista, también en celular (Thony, 2026-11-30: no dentro del
 * botón de filtros). El pueblo **es** el del menú lateral: cambiarlo aquí lo cambia allá, para que
 * la página y el menú no digan cosas distintas. El barrio solo aparece si el pueblo tiene barrios.
 */
export default function PlaceFilterSelects({
  neighborhoodId,
  onNeighborhoodChange,
  isInline = false,
  className,
}: IPlaceFilterSelectsProps) {
  const idPrefix = useId();
  const populatedCenterId = useActivePopulatedCenter();
  const populatedCenterOptions = populatedCenterOptionsOf();
  const isBarrioShown = populatedCenterId !== null && hasNeighborhoods(populatedCenterId);
  const neighborhoodOptions: IOption[] = isBarrioShown
    ? neighborhoodsOf(populatedCenterId).map((neighborhood) => ({
        value: neighborhood.id,
        label: neighborhoodLabelOf(neighborhood),
      }))
    : [];

  const changePopulatedCenter = (value: string) => {
    setActivePopulatedCenter(isKnownPopulatedCenter(value) ? value : null);
    /* El barrio elegido era del pueblo anterior. */
    onNeighborhoodChange("");
  };

  const layoutClass = isInline
    ? "flex items-center justify-end gap-2"
    : cn("grid gap-3", isBarrioShown ? "grid-cols-2" : "grid-cols-1");
  const cellClass = isInline ? "w-48" : "min-w-0 space-y-2";

  return (
    <div className={cn(layoutClass, className)}>
      <div className={cellClass}>
        <Label htmlFor={`${idPrefix}-center`} className={cn(isInline && "sr-only")}>
          Centro poblado
        </Label>
        <Select
          inputId={`${idPrefix}-center`}
          size="md"
          options={populatedCenterOptions}
          isSearchable={false}
          isHighlighted={populatedCenterId !== null}
          value={populatedCenterOptions.find((option) => option.value === (populatedCenterId ?? ALL_VALUE)) ?? null}
          onChange={(option) => changePopulatedCenter(option?.value ?? ALL_VALUE)}
        />
      </div>
      {isBarrioShown && (
        <div className={cellClass}>
          <Label htmlFor={`${idPrefix}-barrio`} className={cn(isInline && "sr-only")}>
            Barrio
          </Label>
          <Select
            inputId={`${idPrefix}-barrio`}
            size="md"
            options={neighborhoodOptions}
            placeholder={isInline ? "Todos los barrios" : ALL_PLACEHOLDER}
            isClearable
            isSearchable={false}
            isHighlighted={neighborhoodId !== ""}
            formatOptionLabel={(option) => (
              <NeighborhoodBadge neighborhood={{ id: option.value, name: option.label }} hasIcon={false} />
            )}
            value={neighborhoodOptions.find((option) => option.value === neighborhoodId) ?? null}
            onChange={(option) => onNeighborhoodChange(option?.value ?? "")}
          />
        </div>
      )}
    </div>
  );
}
