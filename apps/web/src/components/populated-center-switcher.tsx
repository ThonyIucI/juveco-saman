import { isKnownPopulatedCenter } from "@juveco/shared/neighborhoods";
import { useNavigate } from "@tanstack/react-router";

import Select, { type IOption } from "@/common/components/select";
import {
  allowedPopulatedCenters,
  canChooseAllPopulatedCenters,
  setActivePopulatedCenter,
  useActivePopulatedCenter,
} from "@/common/hooks/use-active-populated-center";

const ALL_VALUE = "ALL";

/* Solo los pueblos de quien entró; «Todos» si ve todos o tiene más de uno (Thony, 2026-12-10). */
const optionsOf = (): IOption[] => [
  ...(canChooseAllPopulatedCenters() ? [{ value: ALL_VALUE, label: "Todos los centros poblados" }] : []),
  ...allowedPopulatedCenters().map((center) => ({ value: center.id, label: center.name })),
];

interface IPopulatedCenterSwitcherProps {
  /** En celular, el menú se cierra al cambiar. */
  onChanged?: () => void;
}

/**
 * Selector del centro poblado en el menú lateral, como el de tiendas en id-pos (Thony,
 * 2026-11-30): al cambiar lleva al padrón de ese pueblo. Elegir el mismo no hace nada.
 */
export default function PopulatedCenterSwitcher({ onChanged }: IPopulatedCenterSwitcherProps) {
  const active = useActivePopulatedCenter();
  const navigate = useNavigate();
  const value = active ?? ALL_VALUE;
  const options = optionsOf();

  const change = (next: string) => {
    if (next === value) {
      return;
    }
    setActivePopulatedCenter(isKnownPopulatedCenter(next) ? next : null);
    onChanged?.();
    navigate({ to: "/viviendas" });
  };

  return (
    <Select
      aria-label="Centro poblado"
      options={options}
      isSearchable={false}
      isDisabled={options.length === 1}
      value={options.find((option) => option.value === value) ?? null}
      onChange={(option) => change(option?.value ?? ALL_VALUE)}
    />
  );
}
