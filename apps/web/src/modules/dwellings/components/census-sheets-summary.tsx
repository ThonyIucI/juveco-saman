import { cn } from "@juveco/ui/lib/utils";
import { followUpStatusLabels } from "@juveco/shared/census-events";
import {
  DWELLING_STATUS_SEVERITY,
  EDwellingStatus,
  type IDwellingDetailResource,
  ageGroupLabels,
  dwellingStatusLabels,
  wallMaterialLabels,
} from "@juveco/shared/dwellings";
import {
  type INeighborhood,
  type TPopulatedCenterId,
  neighborhoodLabelOf,
  neighborhoodOf,
  populatedCenterById,
} from "@juveco/shared/neighborhoods";
import { userConditionLabels } from "@juveco/shared/user-profiles";

import { placeFilterOf } from "@/common/utils/place-filter";
import { type IDwellingFilters, missingDataLabels } from "@/modules/dwellings/utils/dwelling-filters";

/*
  La primera hoja de las fichas (Thony, 2026-12-13): «Resumen». Arriba, solo los filtros que
  estaban puestos; debajo, cuántas viviendas, familias y personas salen por estado. Solo van los
  estados que entraron en la descarga: con «Solo con daño» no aparece «Sin daño», porque mostrarlo
  en 0 diría que no hay viviendas sin daño, y no es así.
*/

const CELL = "border border-black px-2 py-1 align-middle";
const HEAD_CELL = `${CELL} bg-neutral-100 text-center font-bold`;
const NUMBER_CELL = `${CELL} text-right tabular-nums`;

/** Lo que sale impreso de una vivienda: cuántas familias (fichas) y personas. */
export interface ISummaryDwelling {
  dwelling: IDwellingDetailResource;
  familyCount: number;
  memberCount: number;
}

interface ICensusSheetsSummaryProps {
  dwellings: ISummaryDwelling[];
  filters: IDwellingFilters;
  populatedCenterId: TPopulatedCenterId | null;
  isOnlyDamaged: boolean;
  orderText: string;
}

interface IFilterItem {
  label: string;
  value: string;
}

const labelsOf = <TValue extends string>(values: TValue[], labels: Record<TValue, string>): string =>
  values.map((value) => labels[value]).join(", ");

/* Solo los filtros puestos, en el orden de la ventana de filtros. */
const filterItemsOf = (
  filters: IDwellingFilters,
  populatedCenterId: TPopulatedCenterId | null,
  isOnlyDamaged: boolean,
): IFilterItem[] => {
  const neighborhoodNames = filters.neighborhoodIds
    .map((id) => neighborhoodOf(id))
    .filter((neighborhood): neighborhood is INeighborhood => neighborhood !== null)
    .map(neighborhoodLabelOf)
    .join(", ");
  return [
    { label: "Centro poblado", value: populatedCenterById(populatedCenterId)?.name ?? "" },
    { label: placeFilterOf(populatedCenterId)?.label ?? "Barrio", value: neighborhoodNames },
    { label: "Estado", value: labelsOf(filters.statuses, dwellingStatusLabels) },
    { label: "Solo con daño", value: isOnlyDamaged ? "Sí" : "" },
    { label: "Condiciones", value: labelsOf(filters.conditions, userConditionLabels) },
    { label: "Edades", value: labelsOf(filters.ageGroups, ageGroupLabels) },
    { label: "Paredes", value: labelsOf(filters.wallMaterials, wallMaterialLabels) },
    { label: "Le falta", value: labelsOf(filters.missing, missingDataLabels) },
    { label: "Seguimiento", value: labelsOf(filters.followUps, followUpStatusLabels) },
    { label: "Búsqueda", value: filters.term.trim() ? `“${filters.term.trim()}”` : "" },
  ].filter((item) => item.value !== "");
};

/* Los estados que entraron: los del filtro (o todos) y, con «Solo con daño», sin «Sin daño». */
const includedStatusesOf = (filters: IDwellingFilters, isOnlyDamaged: boolean): EDwellingStatus[] =>
  Object.values(EDwellingStatus)
    .filter((status) => filters.statuses.length === 0 || filters.statuses.includes(status))
    .filter((status) => !isOnlyDamaged || status !== EDwellingStatus.NONE)
    .sort((a, b) => DWELLING_STATUS_SEVERITY[b] - DWELLING_STATUS_SEVERITY[a]);

interface ICounts {
  dwellings: number;
  families: number;
  people: number;
}

const countsOf = (dwellings: ISummaryDwelling[]): ICounts => ({
  dwellings: dwellings.length,
  families: dwellings.reduce((total, item) => total + item.familyCount, 0),
  people: dwellings.reduce((total, item) => total + item.memberCount, 0),
});

function CountCells({ counts }: { counts: ICounts }) {
  return (
    <>
      <td className={NUMBER_CELL}>{counts.dwellings}</td>
      <td className={NUMBER_CELL}>{counts.families}</td>
      <td className={NUMBER_CELL}>{counts.people}</td>
    </>
  );
}

export default function CensusSheetsSummary({
  dwellings,
  filters,
  populatedCenterId,
  isOnlyDamaged,
  orderText,
}: ICensusSheetsSummaryProps) {
  const filterItems = filterItemsOf(filters, populatedCenterId, isOnlyDamaged);
  const statusRows = includedStatusesOf(filters, isOnlyDamaged).map((status) => ({
    status,
    counts: countsOf(dwellings.filter((item) => item.dwelling.status === status)),
  }));

  return (
    <section className="census-sheet-page rounded-sm bg-white p-[10mm] shadow-sm">
      <header className="census-sheet-title mb-4 rounded-sm bg-[#002060] px-4 py-2.5 text-white">
        <h2 className="text-base font-bold tracking-wide">RESUMEN</h2>
      </header>

      {/* Viñeta, filtro, «:» y valor en columnas: los dos puntos quedan uno debajo del otro. */}
      {filterItems.length > 0 ? (
        <dl className="mb-6 grid grid-cols-[auto_auto_auto_1fr] gap-x-2 gap-y-1">
          {filterItems.map((item) => (
            <div key={item.label} className="contents">
              <span aria-hidden>•</span>
              <dt className="font-bold">{item.label}</dt>
              <span aria-hidden className="font-bold">
                :
              </span>
              <dd className="min-w-0">{item.value}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="mb-6">Sin filtros: todas las viviendas registradas.</p>
      )}

      {/* Centrada, con el total sombreado al final (Thony, 2026-12-13). */}
      <table className="mx-auto w-full max-w-xl table-fixed border-collapse">
        <thead>
          <tr>
            <th className={cn(HEAD_CELL, "w-[34%] text-left")}>Estado</th>
            <th className={HEAD_CELL}>Viviendas</th>
            <th className={HEAD_CELL}>Familias</th>
            <th className={HEAD_CELL}>Personas</th>
          </tr>
        </thead>
        <tbody>
          {statusRows.map((row) => (
            <tr key={row.status}>
              <td className={CELL}>{dwellingStatusLabels[row.status]}</td>
              <CountCells counts={row.counts} />
            </tr>
          ))}
          {/* Al final y sombreado. `census-sheet-title` imprime el fondo: sin él el navegador lo quita. */}
          <tr className="census-sheet-title bg-neutral-200 font-bold">
            <td className={CELL}>Total</td>
            <CountCells counts={countsOf(dwellings)} />
          </tr>
        </tbody>
      </table>

      <p className="mx-auto mt-4 max-w-xl text-neutral-600">{orderText}</p>
    </section>
  );
}
