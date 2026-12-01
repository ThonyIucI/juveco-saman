import { DWELLING_MATERIAL_OTHER_MAX_LENGTH } from "@juveco/shared/dwellings";

import FieldError from "@/common/components/field-error";
import FieldLabel from "@/common/components/field-label";
import InfoTip from "@/common/components/info-tip";
import Select, { type IOption } from "@/common/components/select";
import TextField from "@/common/components/text-field";

/* Paredes, techo y piso comparten el valor «OTHER»: con él se pide cuál. */
const OTHER_MATERIAL = "OTHER";

type TErrors = readonly ({ message?: string } | undefined)[];

interface IMaterialFieldProps {
  id: string;
  /** «Material del techo». */
  label: string;
  help: string;
  options: IOption[];
  value: string;
  otherValue: string;
  isOptional?: boolean;
  errors?: TErrors;
  otherErrors?: TErrors;
  onChange: (value: string) => void;
  onOtherChange: (value: string) => void;
}

/**
 * Un material de la vivienda (paredes, techo o piso): la lista y, con «Otro», cuál es a todo el
 * ancho debajo. Lo usan el formulario del panel y el público, cada uno con su manera de guardar.
 */
export default function MaterialField({
  id,
  label,
  help,
  options,
  value,
  otherValue,
  isOptional = false,
  errors = [],
  otherErrors = [],
  onChange,
  onOtherChange,
}: IMaterialFieldProps) {
  return (
    <>
      <div className="space-y-2">
        <FieldLabel htmlFor={id} isOptional={isOptional} action={<InfoTip label={`Ayuda sobre ${label.toLowerCase()}`}>{help}</InfoTip>}>
          {label}
        </FieldLabel>
        <Select
          inputId={id}
          options={options}
          placeholder="Elige el material"
          isClearable={isOptional}
          isSearchable={false}
          isInvalid={errors.length > 0}
          value={options.find((option) => option.value === value) ?? null}
          onChange={(option) => onChange(option?.value ?? "")}
        />
        <FieldError errors={errors} />
      </div>

      {value === OTHER_MATERIAL && (
        <div className="sm:col-span-2">
          <TextField
            id={`${id}-other`}
            label="Especifica el material"
            autoComplete="off"
            maxLength={DWELLING_MATERIAL_OTHER_MAX_LENGTH}
            placeholder="Ingresa el material"
            value={otherValue}
            errors={otherErrors}
            onValueChange={onOtherChange}
          />
        </div>
      )}
    </>
  );
}
