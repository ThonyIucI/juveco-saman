import { Label } from "@juveco/ui/components/label";
import { Textarea } from "@juveco/ui/components/textarea";

import FieldError from "@/common/components/field-error";

interface INoteFieldProps {
  id: string;
  maxLength: number;
  value: string;
  errors: readonly ({ message?: string } | undefined)[];
  onBlur: () => void;
  onChange: (value: string) => void;
}

/** La nota opcional al final de los formularios de aportes y negocios. */
export default function NoteField({ id, maxLength, value, errors, onBlur, onChange }: INoteFieldProps) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id} isOptional>
        Nota
      </Label>
      <Textarea
        id={id}
        name={id}
        rows={3}
        maxLength={maxLength}
        placeholder="Ingresa una nota"
        aria-invalid={errors.length > 0}
        value={value}
        onBlur={onBlur}
        onChange={(event) => onChange(event.target.value)}
        className="min-h-24 rounded-lg border border-field-border bg-field px-4 py-3 dark:bg-field text-sm font-medium focus-visible:ring-4 focus-visible:ring-ring/30 md:text-sm"
      />
      <FieldError errors={errors} />
    </div>
  );
}
