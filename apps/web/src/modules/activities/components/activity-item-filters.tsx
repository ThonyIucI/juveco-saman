import { Label } from "@juveco/ui/components/label";
import { cn } from "@juveco/ui/lib/utils";
import type { IActivityItemResource } from "@juveco/shared/activity-items";
import { fullName } from "@juveco/shared/people";
import { useId } from "react";

import FiltersModal from "@/common/components/filters-modal";
import NeighborhoodBadge from "@/common/components/neighborhood-badge";
import Select, { type IOption } from "@/common/components/select";
import { ALL_PLACES_FILTER } from "@/common/utils/place-filter";
import {
  EMPTY_ITEM_FILTERS,
  type IActivityItemFilters,
  countActiveFilters,
} from "@/modules/activities/utils/activity-items";

/* Sin filtro elegido: solo «Todos», sin repetir el label. */
const ALL_PLACEHOLDER = "Todos";

/* Las ventas no se limitan al pueblo del menú: van todos los barrios de Samán y los otros pueblos. */
const PLACE_FILTER = ALL_PLACES_FILTER;
const NEIGHBORHOOD_OPTIONS: IOption[] = PLACE_FILTER.options;

interface IFilterFieldsProps {
  filters: IActivityItemFilters;
  /** Los vendedores salen de lo vendido: solo quienes vendieron algo. */
  sellers: IActivityItemResource["seller"][];
  onChange: (filters: IActivityItemFilters) => void;
  /** En escritorio, en una fila a la derecha del buscador; en la modal, uno debajo del otro. */
  isRow?: boolean;
}

/**
 * Vendedor y barrio (acordado 2026-11-07). Vacío es «todos». El estado de pago pasó a los
 * tabs «Pagadas» / «Por pagar» (Thony, 2026-11-11).
 */
export function ActivityItemFilterFields({ filters, sellers, onChange, isRow = false }: IFilterFieldsProps) {
  /* La fila de escritorio y la modal pueden estar montadas a la vez: ids distintos. */
  const idPrefix = useId();
  const ids = { seller: `${idPrefix}-seller`, neighborhood: `${idPrefix}-neighborhood` };
  const sellerOptions: IOption[] = sellers.map((seller) => ({ value: seller.id, label: fullName(seller) }));
  /* En la fila de escritorio, del alto del buscador de al lado; en la modal, del de un formulario. */
  const selectSize = isRow ? "lg" : "md";
  const valueOf = (options: IOption[], value: string) => options.find((option) => option.value === value) ?? null;

  return (
    <div className={cn("grid gap-3", isRow ? "grid-cols-2" : "grid-cols-1")}>
      {/* Con label también en escritorio, y el placeholder solo «Todos» (Thony, 2026-11-09). */}
      <div className="space-y-2">
        <Label htmlFor={ids.seller}>
          Vendedor
        </Label>
        <Select
          inputId={ids.seller}
          size={selectSize}
          options={sellerOptions}
          placeholder={ALL_PLACEHOLDER}
          isClearable
          noOptionsMessage={() => "Todavía nadie vendió"}
          isHighlighted={filters.sellerId !== ""}
          value={valueOf(sellerOptions, filters.sellerId)}
          onChange={(option) => onChange({ ...filters, sellerId: option?.value ?? "" })}
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor={ids.neighborhood}>{PLACE_FILTER.label}</Label>
        <Select
          inputId={ids.neighborhood}
          size={selectSize}
          options={NEIGHBORHOOD_OPTIONS}
          placeholder={ALL_PLACEHOLDER}
          isClearable
          isSearchable={false}
          formatOptionLabel={(option) => (
            <NeighborhoodBadge neighborhood={{ id: option.value, name: option.label }} hasIcon={false} />
          )}
          isHighlighted={filters.neighborhoodId !== ""}
          value={valueOf(NEIGHBORHOOD_OPTIONS, filters.neighborhoodId)}
          onChange={(option) => onChange({ ...filters, neighborhoodId: option?.value ?? "" })}
        />
      </div>
    </div>
  );
}

interface IActivityItemFiltersModalProps extends Omit<IFilterFieldsProps, "isRow"> {
  open: boolean;
  /** Cuántos quedan con los filtros puestos, para el botón «Ver N». */
  resultCount: number;
  onClose: () => void;
}

/** Los filtros en celular, en la modal de filtros común. */
export function ActivityItemFiltersModal({
  open,
  filters,
  sellers,
  resultCount,
  onChange,
  onClose,
}: IActivityItemFiltersModalProps) {
  return (
    <FiltersModal
      open={open}
      activeCount={countActiveFilters(filters)}
      resultCount={resultCount}
      onClear={() => onChange(EMPTY_ITEM_FILTERS)}
      onClose={onClose}
    >
      <ActivityItemFilterFields filters={filters} sellers={sellers} onChange={onChange} />
    </FiltersModal>
  );
}
