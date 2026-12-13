import { Label } from "@juveco/ui/components/label";
import { followUpStatusLabels } from "@juveco/shared/census-events";
import { cn } from "@juveco/ui/lib/utils";
import { EDwellingStatus, ageGroupLabels, dwellingStatusLabels, wallMaterialLabels } from "@juveco/shared/dwellings";
import type { TPopulatedCenterId } from "@juveco/shared/neighborhoods";
import { userConditionLabels } from "@juveco/shared/user-profiles";
import { Check, MapPin } from "lucide-react";
import { useId } from "react";

import FiltersModal from "@/common/components/filters-modal";
import { type IOption, MultiSelect } from "@/common/components/select";
import { placeFilterOf } from "@/common/utils/place-filter";
import {
  EMPTY_DWELLING_FILTERS,
  type IDwellingFilters,
  countActiveDwellingFilters,
  missingDataLabels,
} from "@/modules/dwellings/utils/dwelling-filters";
import { STATUS_PIN_CLASS, STATUS_SELECTED_CLASS } from "@/modules/dwellings/utils/dwelling-status-styles";

/* Sin nada elegido: «Todos», sin repetir el label. */
const ALL_PLACEHOLDER = "Todos";

const optionsOf = (labels: Record<string, string>): IOption[] =>
  Object.entries(labels).map(([value, label]) => ({ value, label }));

/*
  El estado va en badges: solo los tres de daño. «Sin daño» es no tener ninguno: sin badge marcado,
  se ven todas (Thony, 2026-11-29).
*/
const DAMAGE_STATUSES = [EDwellingStatus.AFFECTED, EDwellingStatus.UNINHABITABLE, EDwellingStatus.DESTROYED];

/** Marca o desmarca un estado en los filtros. */
export const toggleStatusFilter = (filters: IDwellingFilters, status: EDwellingStatus): IDwellingFilters => ({
  ...filters,
  statuses: filters.statuses.includes(status)
    ? filters.statuses.filter((item) => item !== status)
    : [...filters.statuses, status],
});

interface IStatusChipProps {
  status: EDwellingStatus;
  isOn: boolean;
  onToggle: () => void;
  /** En la leyenda del mapa: el pin de su color delante y cuántas hay detrás. */
  count?: number;
}

/** Un estado como chip: tocarlo lo marca con su color; tocarlo de nuevo, lo quita. */
export function StatusChip({ status, isOn, onToggle, count }: IStatusChipProps) {
  const isLegend = count !== undefined;
  return (
    <button
      type="button"
      aria-pressed={isOn}
      onClick={onToggle}
      className={cn(
        "flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium whitespace-nowrap transition-colors outline-none focus-visible:ring-4 focus-visible:ring-ring/30",
        isOn
          ? STATUS_SELECTED_CLASS[status]
          : "border-field-border bg-field text-muted-foreground hover:border-primary/50 hover:text-foreground",
      )}
    >
      {isLegend ? (
        <MapPin aria-hidden className={cn("size-4 fill-current stroke-card", STATUS_PIN_CLASS[status])} />
      ) : (
        isOn && <Check aria-hidden className="size-4" />
      )}
      {dwellingStatusLabels[status]}
      {isLegend && <span className="font-semibold text-foreground tabular-nums">{count}</span>}
    </button>
  );
}

interface IStatusFilterProps {
  filters: IDwellingFilters;
  onChange: (filters: IDwellingFilters) => void;
}

/** Afectada, Muy afectada e Inhabitable como chips de filtro. */
export function DwellingStatusFilter({ filters, onChange }: IStatusFilterProps) {
  return (
    <div role="group" aria-label="Estado de la vivienda" className="flex flex-wrap gap-1.5">
      {DAMAGE_STATUSES.map((status) => (
        <StatusChip
          key={status}
          status={status}
          isOn={filters.statuses.includes(status)}
          onToggle={() => onChange(toggleStatusFilter(filters, status))}
        />
      ))}
    </div>
  );
}

/* El barrio según el pueblo elegido en el menú; en un pueblo sin barrios no se muestra. */
const placeFieldOf = (populatedCenterId: TPopulatedCenterId | null) => {
  const placeFilter = placeFilterOf(populatedCenterId);
  return placeFilter ? ({ key: "neighborhoodIds", ...placeFilter } as const) : null;
};

/* Los demás filtros de listas: la clave en `IDwellingFilters`, su etiqueta y sus opciones. */
const FIELDS = [
  { key: "conditions", label: "Condiciones", options: optionsOf(userConditionLabels) },
  { key: "ageGroups", label: "Edades", options: optionsOf(ageGroupLabels) },
  { key: "wallMaterials", label: "Paredes", options: optionsOf(wallMaterialLabels) },
  { key: "missing", label: "Le falta", options: optionsOf(missingDataLabels) },
  { key: "followUps", label: "Seguimiento", options: optionsOf(followUpStatusLabels) },
] as const satisfies readonly { key: Exclude<keyof IDwellingFilters, "term">; label: string; options: IOption[] }[];

type TListKey = (typeof FIELDS)[number]["key"] | "neighborhoodIds";

interface IDwellingFilterFieldsProps {
  filters: IDwellingFilters;
  onChange: (filters: IDwellingFilters) => void;
  /** El pueblo elegido en el menú; `null` es «Todos». */
  populatedCenterId: TPopulatedCenterId | null;
  /** En escritorio, en una fila bajo el buscador; en la modal, uno debajo del otro. */
  isRow?: boolean;
}

/**
 * Barrio (según el pueblo elegido), condiciones, edades, paredes y datos que faltan (Thony, 2026-11-29), cada uno de varias
 * opciones. En la modal, además, el estado en badges.
 */
export function DwellingFilterFields({
  filters,
  populatedCenterId,
  onChange,
  isRow = false,
}: IDwellingFilterFieldsProps) {
  /* La fila de escritorio y la modal pueden estar montadas a la vez: ids distintos. */
  const idPrefix = useId();

  /* Los valores salen de las mismas etiquetas de cada lista: siempre son de su tipo. */
  const change = (key: TListKey, values: readonly IOption[]) =>
    onChange({ ...filters, [key]: values.map((option) => option.value) } as IDwellingFilters);

  return (
    <div className={cn("grid gap-3", isRow ? "grid-cols-3 xl:grid-cols-6" : "grid-cols-1")}>
      {/* En la fila de escritorio, el estado va junto al buscador; en la modal, primero. */}
      {!isRow && (
        <div className="space-y-2">
          <Label>Estado</Label>
          <DwellingStatusFilter filters={filters} onChange={onChange} />
        </div>
      )}
      {[placeFieldOf(populatedCenterId), ...FIELDS].map((field) => {
        if (!field) {
          return null;
        }
        const chosen: readonly string[] = filters[field.key];
        const inputId = `${idPrefix}-${field.key}`;
        return (
          <div key={field.key} className="min-w-0 space-y-2">
            <Label htmlFor={inputId}>{field.label}</Label>
            <MultiSelect
              inputId={inputId}
              /* Del alto del buscador compacto de Viviendas (Thony, 2026-11-29: el grande se veía muy alto). */
              size="md"
              options={field.options}
              placeholder={ALL_PLACEHOLDER}
              isClearable
              isSearchable={false}
              isHighlighted={chosen.length > 0}
              value={field.options.filter((option) => chosen.includes(option.value))}
              onChange={(values) => change(field.key, values)}
            />
          </div>
        );
      })}
    </div>
  );
}

interface IDwellingFiltersModalProps extends Omit<IDwellingFilterFieldsProps, "isRow"> {
  open: boolean;
  /** Cuántas quedan con los filtros puestos, para el botón «Ver N». */
  resultCount: number;
  onClose: () => void;
}

/** Los filtros de viviendas en celular. «Limpiar» deja lo que se escribió en el buscador. */
export function DwellingFiltersModal({
  open,
  filters,
  populatedCenterId,
  resultCount,
  onChange,
  onClose,
}: IDwellingFiltersModalProps) {
  return (
    <FiltersModal
      open={open}
      activeCount={countActiveDwellingFilters(filters)}
      resultCount={resultCount}
      onClear={() => onChange({ ...EMPTY_DWELLING_FILTERS, term: filters.term })}
      onClose={onClose}
    >
      <DwellingFilterFields filters={filters} populatedCenterId={populatedCenterId} onChange={onChange} />
    </FiltersModal>
  );
}
