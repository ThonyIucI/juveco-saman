import { Button } from "@juveco/ui/components/button";
import { Label } from "@juveco/ui/components/label";
import { EReportAudience, type TReportAudience, reportAudienceLabels } from "@juveco/shared/project-report";
import { Globe, Users } from "lucide-react";
import { useEffect, useState } from "react";

import ButtonGroup, { type IButtonGroupOption } from "@/common/components/button-group";
import Modal from "@/common/components/modal";

const AUDIENCE_LABEL_ID = "project-report-audience";
const AUDIENCE_OPTIONS: IButtonGroupOption<TReportAudience>[] = [
  { value: EReportAudience.BOARD, label: reportAudienceLabels[EReportAudience.BOARD], icon: Users },
  { value: EReportAudience.PUBLIC, label: reportAudienceLabels[EReportAudience.PUBLIC], icon: Globe },
];

const AUDIENCE_HELP: Record<TReportAudience, string> = {
  [EReportAudience.BOARD]: "Por actividad: ingresos, gastos y lo que entregó cada persona del equipo.",
  [EReportAudience.PUBLIC]: "Las cuentas claras de la portada: montos por concepto, sin nombres.",
};

interface IProjectReportModalProps {
  open: boolean;
  projectName: string;
  onOpen: (audience: TReportAudience) => void;
  onClose: () => void;
}

/** Antes de ver el balance para imprimir: para quién es (Thony, 2026-12-09). */
export default function ProjectReportModal({ open, projectName, onOpen, onClose }: IProjectReportModalProps) {
  const [audience, setAudience] = useState<TReportAudience>(EReportAudience.BOARD);

  useEffect(() => {
    if (open) {
      setAudience(EReportAudience.BOARD);
    }
  }, [open]);

  return (
    <Modal
      open={open}
      title="Descargar balance"
      subtitle={projectName}
      width="md"
      onClose={onClose}
      footer={
        <Button type="button" className="min-w-32" onClick={() => onOpen(audience)}>
          Ver balance
        </Button>
      }
    >
      <div className="space-y-2">
        <Label id={AUDIENCE_LABEL_ID}>¿Para quién es?</Label>
        <ButtonGroup labelledBy={AUDIENCE_LABEL_ID} options={AUDIENCE_OPTIONS} value={audience} onChange={setAudience} />
        <p className="text-sm text-muted-foreground">{AUDIENCE_HELP[audience]}</p>
      </div>
    </Modal>
  );
}
