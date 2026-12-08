import { Switch } from "@juveco/ui/components/switch";

import FieldLabel from "@/common/components/field-label";
import InfoTip from "@/common/components/info-tip";
import { NO_ELECTRICITY_HELP } from "@/modules/dwellings/utils/dwelling-options";

interface INoElectricityFieldProps {
  id: string;
  hasElectricity: boolean;
  onChange: (hasElectricity: boolean) => void;
}

/**
 * «No tiene luz propia», al lado del medidor (Thony, 2026-12-08). Encendido = la casa no tiene su
 * conexión: el medidor se vacía y se bloquea. Lo usan el formulario del panel y el público.
 */
export default function NoElectricityField({ id, hasElectricity, onChange }: INoElectricityFieldProps) {
  return (
    <div className="space-y-2">
      <FieldLabel htmlFor={id} action={<InfoTip label="Ayuda sobre la luz propia">{NO_ELECTRICITY_HELP}</InfoTip>}>
        No tiene luz propia
      </FieldLabel>
      <div className="flex h-control items-center gap-3">
        <Switch id={id} checked={!hasElectricity} onCheckedChange={(isWithout) => onChange(!isWithout)} />
        <span className="text-sm text-muted-foreground">{hasElectricity ? "No, tiene luz" : "Sí, no tiene luz propia"}</span>
      </div>
    </div>
  );
}
