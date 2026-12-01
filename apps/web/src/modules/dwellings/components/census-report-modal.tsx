import { Button } from "@juveco/ui/components/button";
import { Label } from "@juveco/ui/components/label";
import { FileSpreadsheet, FileText, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";

import ButtonGroup, { type IButtonGroupOption } from "@/common/components/button-group";
import Modal from "@/common/components/modal";
import TextField from "@/common/components/text-field";
import {
  CENSUS_EMERGENCY_MAX_LENGTH,
  type ICensusEvent,
  loadCensusEvent,
  saveCensusEvent,
} from "@/modules/dwellings/utils/census-event";

export type TCensusReportFormat = "excel" | "sheets";

const FORMAT_LABEL_ID = "census-report-format";
const FORMAT_OPTIONS: IButtonGroupOption<TCensusReportFormat>[] = [
  { value: "excel", label: "Padrón en Excel", icon: FileSpreadsheet },
  { value: "sheets", label: "Fichas en PDF", icon: FileText },
];

const FORMAT_HELP: Record<TCensusReportFormat, string> = {
  excel: "Una tabla con todas las personas, para filtrar y contar.",
  sheets: "Una ficha de empadronamiento por familia, lista para imprimir o guardar como PDF.",
};

interface ICensusReportModalProps {
  open: boolean;
  /** Mientras se arma el Excel. */
  isLoading: boolean;
  /** El pueblo elegido en el menú, para decir qué se descarga («Samán» o «todos los pueblos»). */
  placeName: string;
  onDownload: (format: TCensusReportFormat, event: ICensusEvent) => void;
  onClose: () => void;
}

/**
 * Antes de descargar: el formato y los datos del evento que pide la ficha de empadronamiento
 * (Thony, 2026-12-01). Los datos del evento son opcionales y se recuerdan para la próxima.
 */
export default function CensusReportModal({ open, isLoading, placeName, onDownload, onClose }: ICensusReportModalProps) {
  const [format, setFormat] = useState<TCensusReportFormat>("excel");
  const [event, setEvent] = useState<ICensusEvent>(loadCensusEvent);

  useEffect(() => {
    if (open) {
      setEvent(loadCensusEvent());
    }
  }, [open]);

  const patchEvent = (patch: Partial<ICensusEvent>) => setEvent((current) => ({ ...current, ...patch }));

  const download = () => {
    const trimmed = { ...event, emergencyType: event.emergencyType.trim() };
    saveCensusEvent(trimmed);
    onDownload(format, trimmed);
  };

  return (
    <Modal
      open={open}
      title="Descargar padrón"
      subtitle={placeName}
      width="md"
      onClose={onClose}
      footer={
        <Button type="button" className="min-w-32" disabled={isLoading} onClick={download}>
          {isLoading && <Loader2 className="animate-spin motion-reduce:animate-none" />}
          {format === "excel" ? "Descargar" : "Ver fichas"}
        </Button>
      }
    >
      <div className="space-y-5">
        <div className="space-y-2">
          <Label id={FORMAT_LABEL_ID}>Formato</Label>
          <ButtonGroup labelledBy={FORMAT_LABEL_ID} options={FORMAT_OPTIONS} value={format} onChange={setFormat} />
          <p className="text-sm text-muted-foreground">{FORMAT_HELP[format]}</p>
        </div>

        <div className="grid gap-4 border-t border-border pt-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <TextField
              id="census-emergency-type"
              label="Tipo de emergencia"
              isOptional
              autoComplete="off"
              maxLength={CENSUS_EMERGENCY_MAX_LENGTH}
              placeholder="Ingresa el tipo (lluvias intensas, inundación…)"
              value={event.emergencyType}
              errors={[]}
              onValueChange={(emergencyType) => patchEvent({ emergencyType })}
            />
          </div>
          <TextField
            id="census-event-date"
            label="Día del evento"
            isOptional
            type="date"
            value={event.eventDate}
            errors={[]}
            onValueChange={(eventDate) => patchEvent({ eventDate })}
          />
          <TextField
            id="census-event-time"
            label="Hora del evento"
            isOptional
            type="time"
            value={event.eventTime}
            errors={[]}
            onValueChange={(eventTime) => patchEvent({ eventTime })}
          />
        </div>
      </div>
    </Modal>
  );
}
