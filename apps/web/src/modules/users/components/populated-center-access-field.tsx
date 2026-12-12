import { Label } from "@juveco/ui/components/label";
import { POPULATED_CENTERS } from "@juveco/shared/neighborhoods";

import ToggleChips from "@/common/components/toggle-chips";

const CENTER_CHIPS = POPULATED_CENTERS.map((center) => ({ value: center.id, label: center.name }));

interface IPopulatedCenterAccessFieldProps {
  id: string;
  value: readonly string[];
  onChange: (value: string[]) => void;
  className?: string;
}

/**
 * Los centros poblados de un brigadista, como las tiendas de cada usuario en id-pos (Thony,
 * 2026-12-10): se marcan varios. Sin ninguno, ve todos.
 */
export default function PopulatedCenterAccessField({ id, value, onChange, className }: IPopulatedCenterAccessFieldProps) {
  const labelId = `${id}-label`;
  return (
    <div className={className ? `space-y-2 ${className}` : "space-y-2"}>
      <Label id={labelId} isOptional>
        Centros poblados
      </Label>
      <ToggleChips labelledBy={labelId} options={CENTER_CHIPS} value={value} onChange={onChange} />
      <p className="text-sm text-muted-foreground">
        {value.length === 0
          ? "Sin marcar ninguno, ve todos los centros poblados"
          : "Solo ve viviendas, solicitudes y personas de los marcados"}
      </p>
    </div>
  );
}
