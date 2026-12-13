import { Button } from "@juveco/ui/components/button";
import { useEffect, useState } from "react";

import Modal from "@/common/components/modal";
import TextField from "@/common/components/text-field";
import { CENSUS_EMERGENCY_MAX_LENGTH, type ICensusEvent, saveCensusEvent } from "@/modules/dwellings/utils/census-event";

interface ICensusEventModalProps {
  open: boolean;
  event: ICensusEvent;
  onSave: (event: ICensusEvent) => void;
  onClose: () => void;
}

/**
 * Los datos del evento que pide la ficha (Thony, 2026-12-01), ahora desde la vista previa de las
 * fichas (Thony, 2026-12-13): el botón de descarga lleva directo a las fichas. Son opcionales y se
 * recuerdan para la próxima.
 */
export default function CensusEventModal({ open, event, onSave, onClose }: ICensusEventModalProps) {
  const [draft, setDraft] = useState<ICensusEvent>(event);

  useEffect(() => {
    if (open) {
      setDraft(event);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const patchDraft = (patch: Partial<ICensusEvent>) => setDraft((current) => ({ ...current, ...patch }));

  const save = () => {
    const trimmed = { ...draft, emergencyType: draft.emergencyType.trim() };
    saveCensusEvent(trimmed);
    onSave(trimmed);
  };

  return (
    <Modal
      open={open}
      title="Datos del evento"
      subtitle="Salen en cada ficha y en el Excel"
      width="md"
      onClose={onClose}
      footer={
        <Button type="button" className="min-w-32" onClick={save}>
          Guardar
        </Button>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <TextField
            id="census-emergency-type"
            label="Tipo de emergencia"
            isOptional
            autoComplete="off"
            maxLength={CENSUS_EMERGENCY_MAX_LENGTH}
            placeholder="Ingresa el tipo (lluvias intensas, inundación…)"
            value={draft.emergencyType}
            errors={[]}
            onValueChange={(emergencyType) => patchDraft({ emergencyType })}
          />
        </div>
        <TextField
          id="census-event-date"
          label="Día del evento"
          isOptional
          type="date"
          value={draft.eventDate}
          errors={[]}
          onValueChange={(eventDate) => patchDraft({ eventDate })}
        />
        <TextField
          id="census-event-time"
          label="Hora del evento"
          isOptional
          type="time"
          value={draft.eventTime}
          errors={[]}
          onValueChange={(eventTime) => patchDraft({ eventTime })}
        />
      </div>
    </Modal>
  );
}
