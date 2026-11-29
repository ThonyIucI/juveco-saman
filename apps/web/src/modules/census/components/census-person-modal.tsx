import { Button } from "@juveco/ui/components/button";
import { Label } from "@juveco/ui/components/label";
import { useForm, useStore } from "@tanstack/react-form";
import { ChevronRight, Phone } from "lucide-react";
import { useEffect, useState } from "react";

import FieldError from "@/common/components/field-error";
import FormSubmitButtons from "@/common/components/form-submit-buttons";
import FormTabs from "@/common/components/form-tabs";
import Modal from "@/common/components/modal";
import PhoneInput from "@/common/components/phone-input";
import { publicLookupDocumentRequest } from "@/modules/census/services/census.service";
import MemberFamilyFields from "@/modules/dwellings/components/member-family-fields";
import { EMPTY_MEMBER_PERSON, type TMemberPersonValues, memberPersonSchema } from "@/modules/dwellings/utils/member-form";
import {
  DocumentLookupStatus,
  PersonBirthDateField,
  PersonConditionFields,
  PersonDocumentField,
  PersonGenderField,
  PersonNameFields,
} from "@/modules/users/components/person-fields";
import { useDocumentAutofill } from "@/modules/users/hooks/use-document-autofill";

const FORM_ID = "census-person-form";
const DOCUMENT_INPUT_ID = "documentNumber";

type TTab = "main" | "extra";
const MAIN_FIELDS = ["documentNumber", "firstName", "paternalLastName", "maternalLastName", "birthDate", "phone"] as const;

const focusById = (id: string) => requestAnimationFrame(() => document.getElementById(id)?.focus());

interface ICensusPersonModalProps {
  open: boolean;
  /** Con valores: se corrige esa persona de la lista; sin ellos, se agrega una nueva. */
  initialValues: TMemberPersonValues | null;
  /** La primera persona de la casa: es el jefe(a) sí o sí. */
  isFirstPerson: boolean;
  onSave: (values: TMemberPersonValues) => void;
  onClose: () => void;
}

/**
 * Una persona de la vivienda en el formulario público. Dos pasos dentro de la modal, porque
 * nadie toca solo la pestaña «Adicionales»:
 * - **Principales**: DNI (autocompleta nombres, apellidos y fecha con RENIEC), nombres, fecha y
 *   celular. El botón de abajo es «Siguiente», no «Guardar».
 * - **Adicionales**: género, si es jefe(a) y su parentesco, y las condiciones. Recién acá se
 *   agrega a la lista.
 */
export default function CensusPersonModal({ open, initialValues, isFirstPerson, onSave, onClose }: ICensusPersonModalProps) {
  const isEdit = initialValues !== null;
  const [tab, setTab] = useState<TTab>("main");
  const [shouldContinue, setShouldContinue] = useState(false);

  const form = useForm({
    defaultValues: EMPTY_MEMBER_PERSON,
    validators: { onSubmit: memberPersonSchema },
    onSubmit: ({ value }) => {
      onSave(value);
      if (shouldContinue) {
        setShouldContinue(false);
        resetTo({ ...EMPTY_MEMBER_PERSON, isHead: false });
        return;
      }
      onClose();
    },
    onSubmitInvalid: () => {
      const hasMainErrors = MAIN_FIELDS.some((name) => (form.getFieldMeta(name)?.errors.length ?? 0) > 0);
      setTab(hasMainErrors ? "main" : "extra");
    },
  });

  const isDirty = useStore(form.store, (state) => state.isDirty);
  const documentNumber = useStore(form.store, (state) => state.values.documentNumber);
  /* Al corregir, solo consulta si se cambió el DNI: lo ya escrito no se pisa al abrir. */
  const isLookupEnabled = initialValues === null || documentNumber !== initialValues.documentNumber;
  const autofill = useDocumentAutofill(form, isLookupEnabled, publicLookupDocumentRequest);

  /*
    `keepDefaultValues`: sin él, TanStack Form toma estos valores como los nuevos por defecto y en
    el siguiente render `useForm` vuelve a poner los vacíos (por eso «Corregir» abría en blanco).
  */
  const resetTo = (values: TMemberPersonValues) => {
    form.reset(values, { keepDefaultValues: true });
    setTab("main");
    focusById(DOCUMENT_INPUT_ID);
  };

  useEffect(() => {
    if (open) {
      resetTo(initialValues ?? { ...EMPTY_MEMBER_PERSON, isHead: isFirstPerson });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialValues]);

  const goToExtra = () => setTab("extra");

  const submit = (isContinue: boolean) => {
    setShouldContinue(isContinue);
    form.handleSubmit();
  };

  return (
    <Modal
      isDirty={isDirty}
      open={open}
      title={isEdit ? "Corregir persona" : "Agregar persona"}
      width="xl"
      onClose={onClose}
      footer={
        tab === "main" ? (
          <Button type="button" className="min-w-32" onClick={goToExtra}>
            Siguiente
            <ChevronRight />
          </Button>
        ) : (
          <FormSubmitButtons
            formId={FORM_ID}
            isSubmitting={false}
            label={isEdit ? "Guardar cambios" : "Agregar"}
            continueLabel="Agregar y seguir con otra"
            onSubmitAndContinue={isEdit ? undefined : () => submit(true)}
          />
        )
      }
    >
      <FormTabs
        tabs={[
          { value: "main", label: "Principales" },
          { value: "extra", label: "Adicionales" },
        ]}
        value={tab}
        onChange={setTab}
      />

      <form
        id={FORM_ID}
        onSubmit={(event) => {
          event.preventDefault();
          event.stopPropagation();
          /* Enter en «Principales» pasa a «Adicionales», igual que el botón. */
          if (tab === "main") {
            goToExtra();
            return;
          }
          submit(false);
        }}
      >
        <div hidden={tab !== "main"} className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <PersonDocumentField form={form} documentMatch={null} />
            {autofill.isLooking || autofill.isFilled ? (
              <DocumentLookupStatus isLooking={autofill.isLooking} isFilled={autofill.isFilled} />
            ) : (
              <p className="text-xs text-muted-foreground">
                Con el DNI se llenan solos los nombres y la fecha. Si es un bebé o no tiene DNI, déjalo vacío.
              </p>
            )}
          </div>
          <PersonNameFields form={form} isFlat />
          <PersonBirthDateField form={form} />

          <form.Field name="phone">
            {(field) => (
              <div className="space-y-2">
                <Label htmlFor={field.name}>Celular (opcional)</Label>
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
        </div>

        <div hidden={tab !== "extra"} className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <PersonGenderField form={form} />
            <MemberFamilyFields
              form={form}
              isHeadLocked={isFirstPerson && !isEdit}
              headHint={isFirstPerson && !isEdit ? "La primera persona es el jefe(a) de hogar" : null}
            />
          </div>
          <div className="space-y-3 border-t border-border pt-4">
            <p className="text-sm text-muted-foreground">
              Marca las siguientes opciones solo si aplican, sino aplica ninguna deja todo sin marcar.
            </p>
            <PersonConditionFields form={form} />
          </div>
        </div>
      </form>
    </Modal>
  );
}
