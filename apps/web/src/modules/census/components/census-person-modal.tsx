import { Button } from "@juveco/ui/components/button";
import { Checkbox } from "@juveco/ui/components/checkbox";
import { Label } from "@juveco/ui/components/label";
import { cn } from "@juveco/ui/lib/utils";
import { onlyDigits } from "@juveco/shared/phones";
import { useForm, useStore } from "@tanstack/react-form";
import { ChevronRight, Phone } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import FieldError from "@/common/components/field-error";
import FormSubmitButtons from "@/common/components/form-submit-buttons";
import FormTabs from "@/common/components/form-tabs";
import InfoTip from "@/common/components/info-tip";
import Modal from "@/common/components/modal";
import PhoneInput from "@/common/components/phone-input";
import Select, { type IOption } from "@/common/components/select";
import { clearFormSubmitErrors } from "@/common/utils/form-errors";
import { publicLookupDocumentRequest } from "@/modules/census/services/census.service";
import FamilyLivelihoodFields from "@/modules/dwellings/components/family-livelihood-fields";
import { RELATIONSHIP_OPTIONS } from "@/modules/dwellings/components/member-family-fields";
import { EMPTY_MEMBER_PERSON, type TMemberPersonValues, memberPersonSchema } from "@/modules/dwellings/utils/member-form";
import {
  PersonBirthDateField,
  PersonConditionFields,
  PersonDocumentField,
  PersonGenderField,
  PersonNameFields,
  type TPersonFormApi,
} from "@/modules/users/components/person-fields";
import { useMediaQuery } from "@/common/hooks/use-media-query";
import { useDocumentAutofill } from "@/modules/users/hooks/use-document-autofill";

const FORM_ID = "census-person-form";
const DOCUMENT_INPUT_ID = "documentNumber";

/*
  En escritorio hay espacio: 2 pasos (Persona con el celular; Adicionales con la fecha). En celular,
  3 pasos cortos: Persona, Contacto (celular y fecha) y Adicionales.
*/
type TTab = "person" | "contact" | "extra";
const DESKTOP_QUERY = "(min-width: 640px)";
const DESKTOP_TABS: readonly { value: TTab; label: string }[] = [
  { value: "person", label: "Persona" },
  { value: "extra", label: "Adicionales" },
];
const MOBILE_TABS: readonly { value: TTab; label: string }[] = [
  { value: "person", label: "Persona" },
  { value: "contact", label: "Contacto" },
  { value: "extra", label: "Adicionales" },
];
const IDENTITY_FIELDS = [
  "documentNumber",
  "isHead",
  "relationship",
  "firstName",
  "paternalLastName",
  "maternalLastName",
] as const;
type TCheckedField = (typeof IDENTITY_FIELDS)[number] | "phone" | "birthDate";

/* En qué pestaña está cada campo: al fallar el envío se abre la primera con errores. */
const tabFieldsOf = (isDesktop: boolean): Record<Exclude<TTab, "extra">, readonly TCheckedField[]> =>
  isDesktop
    ? { person: [...IDENTITY_FIELDS, "phone"], contact: [] }
    : { person: IDENTITY_FIELDS, contact: ["phone", "birthDate"] };

const focusById = (id: string) => requestAnimationFrame(() => document.getElementById(id)?.focus());

/** El celular de otra persona de la casa, para no repetirlo. */
export interface ITakenPhone {
  /** «51-987654321». */
  phone: string;
  name: string;
}

export const phoneKeyOf = (phone: { countryPrefix: string; number: string }): string =>
  `${phone.countryPrefix}-${onlyDigits(phone.number)}`;

interface IHeadRelationshipFieldProps {
  form: TPersonFormApi;
  isHeadLocked: boolean;
}

/*
  Al lado del DNI: la casilla «Es el jefe(a) de hogar» y, debajo, el parentesco. Al marcarla el
  parentesco se pliega con una transición (no desaparece de golpe); al desmarcarla vuelve.
*/
function HeadRelationshipField({ form, isHeadLocked }: IHeadRelationshipFieldProps) {
  return (
    <form.Field name="isHead">
      {(headField) => {
        const isHead = headField.state.value as boolean;
        return (
          <div className="space-y-2">
            {/*
              El mismo `Label` (y alto) que el de los demás campos: así el parentesco queda a la
              altura del DNI. La casilla (16 px) sobresale pareja de la fila de 14 px.
            */}
            <div className="flex h-3.5 items-center gap-1.5">
              <Label className="cursor-pointer has-disabled:cursor-not-allowed">
                <Checkbox
                  checked={isHead}
                  disabled={isHeadLocked}
                  onCheckedChange={(checked) => headField.handleChange(checked)}
                />
                Jefe(a) de hogar
              </Label>
              <InfoTip label="Ayuda sobre el jefe(a) de hogar">
                {isHeadLocked
                  ? "La primera persona que agregas es el jefe(a) de hogar. Luego puedes marcar a otra."
                  : "Quien responde por la familia. Si no lo es, elige su parentesco con el jefe(a)."}
              </InfoTip>
            </div>

            <div
              inert={isHead}
              className={cn(
                "grid transition-[grid-template-rows,opacity] duration-200 ease-out motion-reduce:transition-none",
                isHead ? "grid-rows-[0fr] opacity-0" : "grid-rows-[1fr] opacity-100",
              )}
            >
              <div className="overflow-hidden">
                <form.Field name="relationship">
                  {(field) => (
                    <div className="space-y-2">
                      <Label htmlFor={field.name} className="sr-only">
                        Parentesco con el jefe(a)
                      </Label>
                      <Select
                        inputId={field.name}
                        options={RELATIONSHIP_OPTIONS}
                        placeholder="Parentesco con el jefe(a)"
                        isSearchable={false}
                        isInvalid={field.state.meta.errors.length > 0}
                        value={RELATIONSHIP_OPTIONS.find((option) => option.value === field.state.value) ?? null}
                        onBlur={field.handleBlur}
                        onChange={(option) => field.handleChange(option?.value ?? "")}
                      />
                      <FieldError errors={field.state.meta.errors} />
                    </div>
                  )}
                </form.Field>
              </div>
            </div>
          </div>
        );
      }}
    </form.Field>
  );
}

interface ICensusPersonModalProps {
  open: boolean;
  /** Con valores: se corrige esa persona de la lista; sin ellos, se agrega una nueva. */
  initialValues: TMemberPersonValues | null;
  /** La primera persona de la casa: es el jefe(a) sí o sí. */
  isFirstPerson: boolean;
  /** Los celulares de las demás personas de la casa: dos personas no comparten celular. */
  takenPhones: ITakenPhone[];
  /**
   * La revisión de solicitudes (Thony, 2026-12-01): el DNI se consulta como admin (sin el límite
   * del público), sin «Agregar y seguir» y la modal espera a que se guarde.
   */
  isReview?: boolean;
  /** Mientras se guarda en la revisión. */
  isSaving?: boolean;
  /**
   * En la revisión, a qué familia de la casa pertenece (Thony, 2026-12-01: alguien marcó a cada
   * integrante como jefe(a) y quedaron todos en familias aparte). Con una sola opción no se muestra.
   */
  familyOptions?: IOption[];
  initialFamily?: number;
  /** En la revisión devuelve si se guardó: si no, la modal sigue abierta con lo escrito. */
  onSave: (values: TMemberPersonValues, family: number) => void | Promise<boolean>;
  onClose: () => void;
}

/**
 * Una persona de la vivienda en el formulario público, por pasos dentro de la modal (los primeros
 * terminan en «Siguiente», no en «Guardar»):
 * - **Persona**: DNI (autocompleta con RENIEC) con la casilla de jefe(a) y el parentesco al lado;
 *   nombres y apellidos. En escritorio, también el celular.
 * - **Contacto** (solo celular): celular y fecha de nacimiento.
 * - **Adicionales**: (en escritorio, la fecha), género y condiciones. Recién acá se agrega a la lista.
 */
export default function CensusPersonModal({
  open,
  initialValues,
  isFirstPerson,
  takenPhones,
  isReview = false,
  isSaving = false,
  familyOptions = [],
  initialFamily = 0,
  onSave,
  onClose,
}: ICensusPersonModalProps) {
  const isEdit = initialValues !== null;
  const isDesktop = useMediaQuery(DESKTOP_QUERY);
  const tabs = isDesktop ? DESKTOP_TABS : MOBILE_TABS;
  const [selectedTab, setTab] = useState<TTab>("person");
  /* Si se agranda la ventana estando en «Contacto», esos campos ya están en «Persona». */
  const tab: TTab = isDesktop && selectedTab === "contact" ? "person" : selectedTab;
  const isLastTab = tab === "extra";
  const [shouldContinue, setShouldContinue] = useState(false);
  const [family, setFamily] = useState(initialFamily);

  const form = useForm({
    defaultValues: EMPTY_MEMBER_PERSON,
    validators: { onSubmit: memberPersonSchema },
    onSubmit: async ({ value }) => {
      if ((await onSave(value, family)) === false) {
        return;
      }
      if (shouldContinue) {
        setShouldContinue(false);
        resetTo({ ...EMPTY_MEMBER_PERSON, isHead: false });
        return;
      }
      onClose();
    },
    onSubmitInvalid: () => {
      const hasErrors = (names: readonly TCheckedField[]) =>
        names.some((name) => (form.getFieldMeta(name)?.errors.length ?? 0) > 0);
      const tabFields = tabFieldsOf(isDesktop);
      setTab(hasErrors(tabFields.person) ? "person" : hasErrors(tabFields.contact) ? "contact" : "extra");
    },
  });

  /*
    Los campos compartidos esperan un formulario genérico. Con `conditions` (arreglo) TanStack tipa
    `pushFieldValue` de forma que no encaja con el genérico; los nombres de campo sí coinciden.
  */
  const personForm = form as unknown as TPersonFormApi;
  const isDirty = useStore(form.store, (state) => state.isDirty);
  /* Al corregir, solo consulta si se cambió el DNI; cerrada, nunca (antes cerrarla disparaba el toast). */
  const autofill = useDocumentAutofill(personForm, {
    isEnabled: open,
    originalDocumentNumber: initialValues?.documentNumber ?? "",
    lookup: isReview ? undefined : publicLookupDocumentRequest,
  });

  /* Encontró a la persona: un toast, no texto metido en el formulario. */
  useEffect(() => {
    if (autofill.isFilled) {
      toast.success("Datos de RENIEC completados");
    }
  }, [autofill.isFilled]);

  /*
    `keepDefaultValues`: sin él, TanStack Form toma estos valores como los nuevos por defecto y en
    el siguiente render `useForm` vuelve a poner los vacíos (por eso «Corregir» abría en blanco).
  */
  const resetTo = (values: TMemberPersonValues) => {
    form.reset(values, { keepDefaultValues: true });
    setTab("person");
    focusById(DOCUMENT_INPUT_ID);
  };

  useEffect(() => {
    if (open) {
      resetTo(initialValues ?? { ...EMPTY_MEMBER_PERSON, isHead: isFirstPerson });
      setFamily(initialFamily);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialValues]);

  const goNext = () => {
    const index = tabs.findIndex((item) => item.value === tab);
    setTab(tabs[Math.min(index + 1, tabs.length - 1)]!.value);
  };

  const submit = (isContinue: boolean) => {
    setShouldContinue(isContinue);
    clearFormSubmitErrors(form);
    form.handleSubmit();
  };

  /* Dos personas de la casa no pueden tener el mismo celular: el servidor tampoco lo acepta. */
  const phoneTakenError = (phone: { countryPrefix: string; number: string }) => {
    if (!onlyDigits(phone.number)) {
      return undefined;
    }
    const taken = takenPhones.find((item) => item.phone === phoneKeyOf(phone));
    return taken
      ? { message: `Ese celular ya es de ${taken.name}. Cada persona va con su propio celular; si no tiene, déjalo vacío.` }
      : undefined;
  };

  /* Uno solo en pantalla: en «Persona» (escritorio) o en «Contacto» (celular). */
  const phoneField = (
    <form.Field name="phone" validators={{ onSubmit: ({ value }) => phoneTakenError(value) }}>
      {(field) => (
        <div className="space-y-2">
          <Label htmlFor={field.name} isOptional>Celular</Label>
          <PhoneInput
            id={field.name}
            icon={Phone}
            value={field.state.value}
            isInvalid={field.state.meta.errors.length > 0}
            onBlur={field.handleBlur}
            onChange={field.handleChange}
          />
          <FieldError errors={field.state.meta.errors} />
        </div>
      )}
    </form.Field>
  );

  return (
    <Modal
      isDirty={isDirty}
      open={open}
      title={isEdit ? "Corregir persona" : "Agregar persona"}
      width="xl"
      onClose={onClose}
      footer={
        isLastTab ? (
          <FormSubmitButtons
            formId={FORM_ID}
            isSubmitting={isSaving}
            label={isEdit ? "Guardar cambios" : "Agregar"}
            continueLabel="Agregar y seguir con otra"
            onSubmitAndContinue={isEdit || isReview ? undefined : () => submit(true)}
          />
        ) : (
          <Button type="button" className="min-w-32" onClick={goNext}>
            Siguiente
            <ChevronRight />
          </Button>
        )
      }
    >
      <FormTabs tabs={tabs} value={tab} onChange={setTab} />

      <form
        id={FORM_ID}
        onSubmit={(event) => {
          event.preventDefault();
          event.stopPropagation();
          /* Enter en los primeros pasos pasa al siguiente, igual que el botón. */
          if (!isLastTab) {
            goNext();
            return;
          }
          submit(false);
        }}
      >
        <div hidden={tab !== "person"} className="space-y-4">
          {familyOptions.length > 1 && (
            <div className="space-y-2">
              <Label htmlFor="family">Familia</Label>
              <Select
                inputId="family"
                options={familyOptions}
                isSearchable={false}
                value={familyOptions.find((option) => option.value === String(family)) ?? null}
                onChange={(option) => setFamily(Number(option?.value ?? initialFamily))}
              />
            </div>
          )}
          {/* DNI y jefe(a) uno al lado del otro, también en celular. */}
          <div className="grid grid-cols-2 gap-3 sm:gap-4">
            <div className="min-w-0 space-y-1.5">
              <PersonDocumentField
                form={personForm}
                documentMatch={null}
                isLooking={autofill.isLooking}
                hint="Con el DNI se llenan solos los nombres y la fecha de nacimiento. Si es un bebé o no tiene DNI, déjalo vacío."
              />
            </div>
            <div className="min-w-0">
              <HeadRelationshipField form={personForm} isHeadLocked={isFirstPerson && !isEdit} />
            </div>
          </div>
          {/* En escritorio el celular llena el hueco al lado del apellido materno. */}
          <div className="grid gap-4 sm:grid-cols-2">
            <PersonNameFields form={personForm} isFlat />
            {isDesktop && phoneField}
          </div>
        </div>

        {!isDesktop && (
          <div hidden={tab !== "contact"} className="grid gap-4">
            {phoneField}
            <PersonBirthDateField form={personForm} />
          </div>
        )}

        <div hidden={tab !== "extra"} className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            {isDesktop && <PersonBirthDateField form={personForm} />}
            <PersonGenderField form={personForm} />
          </div>
          <div className="space-y-3 border-t border-border pt-4">
            <PersonConditionFields form={personForm} />
          </div>
          <FamilyLivelihoodFields form={personForm} />
        </div>
      </form>
    </Modal>
  );
}
