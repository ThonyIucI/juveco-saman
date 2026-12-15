import { Button } from "@juveco/ui/components/button";
import { Label } from "@juveco/ui/components/label";
import { Textarea } from "@juveco/ui/components/textarea";
import { cn } from "@juveco/ui/lib/utils";
import { PERSON_NAME_MAX_LENGTH, fullName } from "@juveco/shared/people";
import {
  CHRONIC_ILLNESS_MAX_LENGTH,
  CONDITION_NOTE_MAX_LENGTH,
  DISABILITY_OTHER_MAX_LENGTH,
  DOCUMENT_NUMBER_LENGTH,
  EDisabilityType,
  EGender,
  EUserCondition,
  GESTATION_MONTHS_RANGE,
  type IPersonMatchResource,
  disabilityTypeLabels,
  genderLabels,
  personalDamageLabels,
} from "@juveco/shared/user-profiles";
import type { ReactFormExtendedApi } from "@tanstack/react-form";
import { CircleCheck, IdCard, Loader2, Mars, TriangleAlert, Venus } from "lucide-react";
import { Fragment } from "react";

import FieldError from "@/common/components/field-error";
import InfoTip from "@/common/components/info-tip";
import type { IOptionCard } from "@/common/components/option-cards";
import Select, { type IOption } from "@/common/components/select";
import TextField from "@/common/components/text-field";
import { formatWrittenDateInput } from "@/common/utils/person-form";

import ConditionChips from "./condition-chips";
import SurnameField from "./surname-field";

/**
 * Los campos de una persona que comparten el formulario de usuario y el de integrante de una
 * vivienda, uno por uno para que cada formulario los agrupe como le toca. Reciben el formulario
 * del padre; sus nombres de campo son los de `personFormSchema`.
 */

/* El formulario del padre trae además sus propios campos: solo se usan los de la persona. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type TPersonFormApi = ReactFormExtendedApi<any, any, any, any, any, any, any, any, any, any, any, any>;

const CONDITIONS_LABEL_ID = "person-conditions-label";
const GENDER_LABEL_ID = "person-gender-label";
const BIRTH_DATE_INPUT_LENGTH = 10;
/* «Ninguno» va primero y es el valor vacío: casi nadie tiene daños personales. */
const NO_DAMAGE = "";
const DAMAGE_OPTIONS: IOption[] = [
  { value: NO_DAMAGE, label: "Ninguno" },
  ...Object.entries(personalDamageLabels).map(([value, label]) => ({ value, label })),
];
const DISABILITY_OPTIONS: IOption[] = Object.entries(disabilityTypeLabels).map(([value, label]) => ({ value, label }));
const GESTATION_OPTIONS: IOption[] = Array.from(
  { length: GESTATION_MONTHS_RANGE.max - GESTATION_MONTHS_RANGE.min + 1 },
  (_, index) => {
    const months = GESTATION_MONTHS_RANGE.min + index;
    return { value: String(months), label: months === 1 ? "1 mes" : `${months} meses` };
  },
);

const GENDER_OPTIONS: IOptionCard<EGender>[] = [
  { value: EGender.FEMALE, label: genderLabels[EGender.FEMALE], icon: Venus },
  { value: EGender.MALE, label: genderLabels[EGender.MALE], icon: Mars },
];

interface IPersonFieldsProps {
  form: TPersonFormApi;
}

/**
 * Nombres, apellido paterno y apellido materno. `isFlat`: los tres sueltos, para que el padre
 * los acomode en su propia grilla (el de integrante, en dos columnas como id-pos).
 */
export function PersonNameFields({ form, isFlat = false }: IPersonFieldsProps & { isFlat?: boolean }) {
  return (
    <>
      <form.Field name="firstName">
        {(field) => (
          <TextField
            id={field.name}
            label="Nombres"
            autoCapitalize="characters"
            maxLength={PERSON_NAME_MAX_LENGTH}
            placeholder="Ingresa los nombres"
            value={field.state.value}
            errors={field.state.meta.errors}
            onBlur={field.handleBlur}
            onValueChange={field.handleChange}
          />
        )}
      </form.Field>

      <div className={isFlat ? "contents" : "grid gap-4 sm:grid-cols-2"}>
        {/* Con sugerencias de los ya escritos, para que cada familia quede escrita siempre igual. */}
        <form.Field name="paternalLastName">
          {(field) => (
            <SurnameField
              id={field.name}
              label="Apellido paterno"
              placeholder="Ingresa el apellido paterno"
              value={field.state.value}
              errors={field.state.meta.errors}
              onBlur={field.handleBlur}
              onValueChange={field.handleChange}
            />
          )}
        </form.Field>

        <form.Field name="maternalLastName">
          {(field) => (
            <SurnameField
              id={field.name}
              label="Apellido materno"
              placeholder="Ingresa el apellido materno"
              value={field.state.value}
              errors={field.state.meta.errors}
              onBlur={field.handleBlur}
              onValueChange={field.handleChange}
            />
          )}
        </form.Field>
      </div>
    </>
  );
}

interface IPersonDocumentFieldProps extends IPersonFieldsProps {
  /** Quien ya tiene ese DNI (bloquea el guardado). */
  documentMatch: IPersonMatchResource | null;
  /** «Ver persona»: lleva a su registro. */
  onViewMatch?: (id: string) => void;
  /** Con él, en vez de «Ver persona» se ofrece «Usar esta persona» (elegirla en lugar de crearla). */
  onUseMatch?: (id: string) => void;
  /** El DNI solo y grande, como primer paso. */
  isLarge?: boolean;
}

/** El DNI (opcional) y, si ya existe, quién lo tiene. */
export function PersonDocumentField({
  form,
  documentMatch,
  onViewMatch,
  onUseMatch,
  isLarge = false,
  hint,
  isLooking = false,
}: IPersonDocumentFieldProps & { hint?: string; isLooking?: boolean }) {
  /* Ayuda e indicador de consulta al lado de la etiqueta: no ocupan una línea bajo el campo. */
  const labelAction =
    hint || isLooking ? (
      <>
        {hint && <InfoTip label="Ayuda sobre el DNI">{hint}</InfoTip>}
        {isLooking && <Loader2 aria-label="Consultando RENIEC" className="size-3.5 animate-spin text-muted-foreground" />}
      </>
    ) : undefined;
  const matchAction = onUseMatch
    ? { label: "Usar esta persona", run: onUseMatch }
    : onViewMatch
      ? { label: "Ver persona", run: onViewMatch }
      : null;

  return (
    <form.Field name="documentNumber">
      {(field) => (
        <div className="space-y-2">
          <TextField
            id={field.name}
            label="DNI"
            labelAction={labelAction}
            icon={IdCard}
            inputMode="numeric"
            autoComplete="off"
            maxLength={DOCUMENT_NUMBER_LENGTH}
            placeholder="Ingresa el DNI"
            className={isLarge ? "h-control-lg text-lg tracking-widest tabular-nums" : undefined}
            value={field.state.value}
            errors={field.state.meta.errors}
            onBlur={field.handleBlur}
            onValueChange={(value) => field.handleChange(value.replace(/\D/g, ""))}
          />
          {documentMatch && (
            <p role="alert" className="text-sm font-semibold text-destructive">
              «{fullName(documentMatch)}» ya tiene este DNI.{" "}
              {matchAction && (
                <button
                  type="button"
                  onClick={() => matchAction.run(documentMatch.id)}
                  className="cursor-pointer underline underline-offset-2"
                >
                  {matchAction.label}
                </button>
              )}
            </p>
          )}
        </div>
      )}
    </form.Field>
  );
}

/** Bajo el DNI: «Consultando RENIEC…» y luego «Datos de RENIEC completados». */
export function DocumentLookupStatus({ isLooking, isFilled }: { isLooking: boolean; isFilled: boolean }) {
  if (isLooking) {
    return (
      <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
        <Loader2 aria-hidden className="size-4 animate-spin" />
        Consultando RENIEC…
      </p>
    );
  }
  if (isFilled) {
    return (
      <p role="status" className="flex items-center gap-1.5 text-sm font-medium text-success">
        <CircleCheck aria-hidden className="size-4 shrink-0" />
        Datos de RENIEC completados.
      </p>
    );
  }
  return null;
}

/** Fecha de nacimiento, escrita «día/mes/año». */
export function PersonBirthDateField({ form }: IPersonFieldsProps) {
  return (
    <form.Field name="birthDate">
      {(field) => (
        <TextField
          id={field.name}
          label="Fecha de nacimiento (día/mes/año)"
          inputMode="numeric"
          autoComplete="off"
          maxLength={BIRTH_DATE_INPUT_LENGTH}
          placeholder="Ingresa la fecha"
          value={field.state.value}
          errors={field.state.meta.errors}
          onBlur={field.handleBlur}
          onValueChange={(value) => field.handleChange(formatWrittenDateInput(value))}
        />
      )}
    </form.Field>
  );
}

/* El nombre de alguien ya registrado, con su DNI si tiene; con `onView`, se abre su registro. */
function MatchName({ match, onView }: { match: IPersonMatchResource; onView?: (id: string) => void }) {
  const text = match.documentNumber ? `${fullName(match)} (DNI ${match.documentNumber})` : fullName(match);
  if (!onView) {
    return <>{text}</>;
  }
  return (
    <button type="button" onClick={() => onView(match.id)} className="cursor-pointer underline underline-offset-2">
      {text}
    </button>
  );
}

interface INameMatchesWarningProps {
  nameMatches: IPersonMatchResource[];
  /** Tocar un nombre lleva a su registro. */
  onViewMatch?: (id: string) => void;
  /** Con estas dos, se elige: es una de ellas (se vincula) o es otra persona (se crea). */
  onChooseSame?: (match: IPersonMatchResource) => void;
  onChooseOther?: () => void;
}

/**
 * Quienes tienen los mismos nombres y apellido paterno (y no otro materno, otra fecha ni otro DNI):
 * puede ser otra persona con el mismo nombre, así que se deja guardar igual. Con `onChooseSame`,
 * además se puede decir que es la misma (Thony, 2026-12-14).
 */
export function NameMatchesWarning({ nameMatches, onViewMatch, onChooseSame, onChooseOther }: INameMatchesWarningProps) {
  if (nameMatches.length === 0) {
    return null;
  }
  if (onChooseSame && onChooseOther) {
    return <NameMatchesChoice nameMatches={nameMatches} onChooseSame={onChooseSame} onChooseOther={onChooseOther} />;
  }
  return (
    <div role="status" className="flex items-start gap-1.5 text-sm font-medium text-yellow">
      <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
      <p>
        {nameMatches.length === 1 ? "Ya hay alguien con ese nombre: " : "Ya hay personas con ese nombre: "}
        {nameMatches.map((match, index) => (
          <Fragment key={match.id}>
            {index > 0 && ", "}
            <MatchName match={match} onView={onViewMatch} />
          </Fragment>
        ))}
        . Si es otra persona, puedes guardar igual.
      </p>
    </div>
  );
}

interface INameMatchesChoiceProps {
  nameMatches: IPersonMatchResource[];
  onChooseSame: (match: IPersonMatchResource) => void;
  onChooseOther: () => void;
}

/*
  Cada coincidencia con «Es esta persona», salvo la que ya integra una familia: una persona está
  en una sola, y para traerla primero se la quita de allá. «Es otra persona» oculta el aviso y se
  crea alguien nuevo, que no está en ninguna vivienda.
*/
function NameMatchesChoice({ nameMatches, onChooseSame, onChooseOther }: INameMatchesChoiceProps) {
  return (
    <div role="status" className="space-y-1">
      <p className="flex items-start gap-1.5 text-sm font-medium text-yellow">
        <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
        {nameMatches.length === 1
          ? "Ya hay alguien con ese nombre. ¿Es la misma persona?"
          : "Ya hay personas con ese nombre. ¿Es alguna de ellas?"}
      </p>
      <ul className="divide-y divide-border">
        {nameMatches.map((match) => (
          <li key={match.id} className="flex items-center justify-between gap-3 py-2">
            <div className="min-w-0 text-sm">
              <p className="font-medium text-foreground">
                <MatchName match={match} />
              </p>
              {match.dwellingCode && (
                <p className="text-muted-foreground">
                  Ya integra la vivienda {match.dwellingCode}. Para traerla, primero quítala de allá.
                </p>
              )}
            </div>
            {!match.dwellingCode && (
              <Button type="button" variant="outline" size="xs" className="shrink-0" onClick={() => onChooseSame(match)}>
                Es esta persona
              </Button>
            )}
          </li>
        ))}
      </ul>
      <Button type="button" variant="link" className="h-auto px-0 text-sm" onClick={onChooseOther}>
        Es otra persona
      </Button>
    </div>
  );
}

interface IPhoneMatchWarningProps {
  /** Quien ya tiene ese celular (bloquea el guardado: el número no se repite). */
  phoneMatch: IPersonMatchResource | null;
  /** «Ver persona»: lleva a su registro. */
  onViewMatch?: (id: string) => void;
}

/** Bajo el celular: quién ya lo tiene, como el aviso del DNI. */
export function PhoneMatchWarning({ phoneMatch, onViewMatch }: IPhoneMatchWarningProps) {
  if (!phoneMatch) {
    return null;
  }
  return (
    <p role="alert" className="text-sm font-semibold text-destructive">
      «{fullName(phoneMatch)}» ya tiene este celular.{" "}
      {onViewMatch && (
        <button
          type="button"
          onClick={() => onViewMatch(phoneMatch.id)}
          className="cursor-pointer underline underline-offset-2"
        >
          Ver persona
        </button>
      )}
    </p>
  );
}

/* Color de cada opción elegida: rosado para femenino, azul para masculino. */
export const GENDER_SELECTED_CLASS: Record<EGender, string> = {
  [EGender.FEMALE]: "bg-pink-100 text-pink-700 dark:bg-pink-500/20 dark:text-pink-200",
  [EGender.MALE]: "bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-200",
};

/**
 * Femenino o masculino en **un solo grupo de botones unidos**. Obligatorio: una vez elegido,
 * solo se cambia por el otro; no se puede dejar sin ninguno.
 */
export function PersonGenderField({ form }: IPersonFieldsProps) {
  return (
    <form.Field name="gender">
      {(field) => (
        <div className="space-y-2">
          <Label id={GENDER_LABEL_ID}>Género</Label>
          <div
            role="radiogroup"
            aria-labelledby={GENDER_LABEL_ID}
            className="flex h-control divide-x divide-field-border overflow-hidden rounded-lg border border-field-border bg-field"
          >
            {GENDER_OPTIONS.map(({ value, label, icon: Icon }) => {
              const isSelected = field.state.value === value;
              return (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  onClick={() => field.handleChange(value)}
                  className={cn(
                    "flex flex-1 cursor-pointer items-center justify-center gap-2 text-sm font-semibold transition-colors outline-none focus-visible:bg-muted",
                    isSelected ? GENDER_SELECTED_CLASS[value] : "text-muted-foreground hover:bg-muted",
                  )}
                >
                  <Icon aria-hidden className="size-4.5" />
                  {label}
                </button>
              );
            })}
          </div>
          <FieldError errors={field.state.meta.errors} />
        </div>
      )}
    </form.Field>
  );
}

/**
 * Daños personales, condiciones de prioridad (chips) con el dato que pide cada una en la ficha de
 * empadronamiento (meses de gestación, tipo de discapacidad, qué enfermedad) y su detalle. Las
 * condiciones son opcionales; su dato, obligatorio si se marcó.
 */
export function PersonConditionFields({ form }: IPersonFieldsProps) {
  return (
    <>
      <form.Field name="personalDamage">
        {(field) => (
          <div className="space-y-2 sm:max-w-[calc(50%-0.5rem)]">
            <Label htmlFor={field.name}>Daños personales</Label>
            <Select
              inputId={field.name}
              options={DAMAGE_OPTIONS}
              isSearchable={false}
              value={DAMAGE_OPTIONS.find((option) => option.value === field.state.value) ?? DAMAGE_OPTIONS[0]}
              onBlur={field.handleBlur}
              onChange={(option) => field.handleChange(option?.value ?? NO_DAMAGE)}
            />
          </div>
        )}
      </form.Field>

      <form.Field name="conditions">
        {(field) => (
          <div className="space-y-2">
            <Label id={CONDITIONS_LABEL_ID} isOptional>Condiciones de prioridad</Label>
            <ConditionChips labelledBy={CONDITIONS_LABEL_ID} value={field.state.value} onChange={field.handleChange} />
          </div>
        )}
      </form.Field>

      <form.Subscribe selector={(state: { values: { conditions: string[] } }) => state.values.conditions}>
        {(conditions: string[]) => (
          <ConditionDetailFields
            form={form}
            isPregnant={conditions.includes(EUserCondition.PREGNANT)}
            hasDisability={conditions.includes(EUserCondition.DISABILITY)}
            hasChronicIllness={conditions.includes(EUserCondition.CHRONIC_ILLNESS)}
          />
        )}
      </form.Subscribe>

      <form.Field name="conditionNote">
        {(field) => (
          <div className="space-y-2">
            <Label htmlFor={field.name} isOptional>Detalle de las condiciones</Label>
            <Textarea
              id={field.name}
              name={field.name}
              rows={2}
              maxLength={CONDITION_NOTE_MAX_LENGTH}
              placeholder="Ingresa el detalle"
              aria-invalid={field.state.meta.errors.length > 0}
              value={field.state.value}
              onBlur={field.handleBlur}
              onChange={(event) => field.handleChange(event.target.value)}
              className="min-h-20 rounded-lg border border-field-border bg-field px-4 py-3 dark:bg-field text-sm font-medium focus-visible:ring-4 focus-visible:ring-ring/30 md:text-sm"
            />
            <FieldError errors={field.state.meta.errors} />
          </div>
        )}
      </form.Field>
    </>
  );
}

interface IConditionDetailFieldsProps extends IPersonFieldsProps {
  isPregnant: boolean;
  hasDisability: boolean;
  hasChronicIllness: boolean;
}

/* Lo que pide la ficha de cada condición marcada, en dos columnas. */
function ConditionDetailFields({ form, isPregnant, hasDisability, hasChronicIllness }: IConditionDetailFieldsProps) {
  if (!isPregnant && !hasDisability && !hasChronicIllness) {
    return null;
  }
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {isPregnant && (
        <form.Field name="gestationMonths">
          {(field) => (
            <div className="space-y-2">
              <Label htmlFor={field.name}>Meses de gestación</Label>
              <Select
                inputId={field.name}
                options={GESTATION_OPTIONS}
                placeholder="Elige los meses"
                isSearchable={false}
                isInvalid={field.state.meta.errors.length > 0}
                value={GESTATION_OPTIONS.find((option) => option.value === field.state.value) ?? null}
                onBlur={field.handleBlur}
                onChange={(option) => field.handleChange(option?.value ?? "")}
              />
              <FieldError errors={field.state.meta.errors} />
            </div>
          )}
        </form.Field>
      )}

      {hasDisability && (
        <form.Field name="disabilityType">
          {(field) => (
            <div className="space-y-2">
              <Label htmlFor={field.name}>Tipo de discapacidad</Label>
              <Select
                inputId={field.name}
                options={DISABILITY_OPTIONS}
                placeholder="Elige el tipo"
                isSearchable={false}
                isInvalid={field.state.meta.errors.length > 0}
                value={DISABILITY_OPTIONS.find((option) => option.value === field.state.value) ?? null}
                onBlur={field.handleBlur}
                onChange={(option) => field.handleChange(option?.value ?? "")}
              />
              <FieldError errors={field.state.meta.errors} />
            </div>
          )}
        </form.Field>
      )}

      {/* «Otra»: hay que decir cuál, al lado del tipo. */}
      {hasDisability && (
        <form.Subscribe selector={(state: { values: { disabilityType: string } }) => state.values.disabilityType}>
          {(disabilityType: string) =>
            disabilityType === EDisabilityType.OTHER && (
              <form.Field name="disabilityOther">
                {(field) => (
                  <TextField
                    id={field.name}
                    label="¿Qué discapacidad tiene?"
                    autoComplete="off"
                    maxLength={DISABILITY_OTHER_MAX_LENGTH}
                    placeholder="Ingresa la discapacidad"
                    value={field.state.value}
                    errors={field.state.meta.errors}
                    onBlur={field.handleBlur}
                    onValueChange={field.handleChange}
                  />
                )}
              </form.Field>
            )
          }
        </form.Subscribe>
      )}

      {hasChronicIllness && (
        <form.Field name="chronicIllness">
          {(field) => (
            <TextField
              id={field.name}
              label="¿Qué enfermedad tiene?"
              autoComplete="off"
              maxLength={CHRONIC_ILLNESS_MAX_LENGTH}
              placeholder="Ingresa la enfermedad (diabetes, hipertensión…)"
              value={field.state.value}
              errors={field.state.meta.errors}
              onBlur={field.handleBlur}
              onValueChange={field.handleChange}
            />
          )}
        </form.Field>
      )}
    </div>
  );
}
