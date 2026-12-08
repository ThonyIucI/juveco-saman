import { DWELLING_MATERIAL_OTHER_MAX_LENGTH } from "@juveco/shared/dwellings";

import FieldError from "@/common/components/field-error";
import FieldLabel from "@/common/components/field-label";
import InfoTip from "@/common/components/info-tip";
import Select, { type IOption } from "@/common/components/select";
import TextField from "@/common/components/text-field";

/* Paredes, techo, piso y agua comparten el valor «OTHER»: con él se pide cuál. */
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
  /** Los textos de la lista y del «Otro»; por defecto, los de un material. El agua pone los suyos. */
  placeholder?: string;
  otherLabel?: string;
  otherPlaceholder?: string;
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
  placeholder = "Elige el material",
  otherLabel = "Especifica el material",
  otherPlaceholder = "Ingresa el material",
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
          placeholder={placeholder}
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
            label={otherLabel}
            autoComplete="off"
            maxLength={DWELLING_MATERIAL_OTHER_MAX_LENGTH}
            placeholder={otherPlaceholder}
            value={otherValue}
            errors={otherErrors}
            onValueChange={onOtherChange}
          />
        </div>
      )}
    </>
  );
}
