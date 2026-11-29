import { Label } from "@juveco/ui/components/label";
import { Textarea } from "@juveco/ui/components/textarea";
import {
  CENSUS_REJECT_REASON_MAX_LENGTH,
  CENSUS_REJECT_REASON_MESSAGE,
} from "@juveco/shared/census-submissions";
import { type FormEvent, useEffect, useState } from "react";

import FieldError from "@/common/components/field-error";
import FormSubmitButtons from "@/common/components/form-submit-buttons";
import Modal from "@/common/components/modal";

const FORM_ID = "reject-submission-form";

interface IRejectSubmissionModalProps {
  open: boolean;
  isSubmitting: boolean;
  onReject: (reason: string) => void;
  onClose: () => void;
}

/** Rechazar con motivo: queda en la solicitud para saber por qué no entró al censo. */
export default function RejectSubmissionModal({ open, isSubmitting, onReject, onClose }: IRejectSubmissionModalProps) {
  const [reason, setReason] = useState("");
  const [hasTried, setHasTried] = useState(false);

  useEffect(() => {
    if (open) {
      setReason("");
      setHasTried(false);
    }
  }, [open]);

  const trimmed = reason.trim();
  const errors = hasTried && !trimmed ? [{ message: CENSUS_REJECT_REASON_MESSAGE }] : [];

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    setHasTried(true);
    if (trimmed && !isSubmitting) {
      onReject(trimmed);
    }
  };

  return (
    <Modal
      open={open}
      title="Rechazar solicitud"
      width="sm"
      isDirty={trimmed !== ""}
      onClose={onClose}
      footer={<FormSubmitButtons formId={FORM_ID} isSubmitting={isSubmitting} label="Rechazar" />}
    >
      <form id={FORM_ID} onSubmit={handleSubmit} className="space-y-2">
        <Label htmlFor="reject-reason">Motivo</Label>
        <Textarea
          id="reject-reason"
          rows={3}
          autoFocus
          maxLength={CENSUS_REJECT_REASON_MAX_LENGTH}
          placeholder="Ingresa el motivo (p. ej. «Repetida: ya está como SAM-012»)"
          aria-invalid={errors.length > 0}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          className="min-h-24 rounded-lg border border-field-border bg-field px-4 py-3 text-sm font-medium focus-visible:ring-4 focus-visible:ring-ring/30 md:text-sm dark:bg-field"
        />
        <FieldError errors={errors} />
      </form>
    </Modal>
  );
}
