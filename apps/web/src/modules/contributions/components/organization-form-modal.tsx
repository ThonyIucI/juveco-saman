import { Label } from "@juveco/ui/components/label";
import type { IUserResource } from "@juveco/shared/users";
import {
  EOrganizationType,
  type IOrganizationInput,
  type IOrganizationResource,
  ORGANIZATION_NAME_LENGTH_MESSAGE,
  ORGANIZATION_NAME_MAX_LENGTH,
  ORGANIZATION_NAME_REQUIRED_MESSAGE,
  ORGANIZATION_NOTE_LENGTH_MESSAGE,
  ORGANIZATION_NOTE_MAX_LENGTH,
  ORGANIZATION_TYPES,
  type TOrganizationType,
  organizationTypeLabels,
} from "@juveco/shared/organizations";
import { useForm, useStore } from "@tanstack/react-form";
import { Landmark, Store } from "lucide-react";
import { useEffect, useMemo } from "react";
import z from "zod";

import FieldError from "@/common/components/field-error";
import FormSubmitButtons from "@/common/components/form-submit-buttons";
import Modal from "@/common/components/modal";
import OptionCards, { type IOptionCard } from "@/common/components/option-cards";
import TextField from "@/common/components/text-field";
import UserSearch from "@/modules/users/components/user-search";

import NoteField from "./note-field";

const FORM_ID = "organization-form";

const TYPE_OPTIONS: IOptionCard<TOrganizationType>[] = [
  { value: EOrganizationType.BUSINESS, label: organizationTypeLabels.BUSINESS, icon: Store },
  { value: EOrganizationType.INSTITUTION, label: organizationTypeLabels.INSTITUTION, icon: Landmark },
];

const OWNER_REQUIRED_MESSAGE = "Elige quién está a cargo.";

/* La encargada se elige solo cuando el negocio se crea desde un aporte. */
const buildFormSchema = (isOwnerChosen: boolean) =>
  z.object({
    ownerUserId: isOwnerChosen ? z.string().min(1, OWNER_REQUIRED_MESSAGE) : z.string(),
    type: z.enum(ORGANIZATION_TYPES),
    name: z
      .string()
      .trim()
      .min(1, ORGANIZATION_NAME_REQUIRED_MESSAGE)
      .max(ORGANIZATION_NAME_MAX_LENGTH, ORGANIZATION_NAME_LENGTH_MESSAGE),
    note: z.string().max(ORGANIZATION_NOTE_MAX_LENGTH, ORGANIZATION_NOTE_LENGTH_MESSAGE),
  });

type TOrganizationFormValues = z.input<ReturnType<typeof buildFormSchema>>;

const buildDefaults = (organization?: IOrganizationResource, name = ""): TOrganizationFormValues => ({
  ownerUserId: organization?.ownerUserId ?? "",
  type: organization?.type ?? EOrganizationType.BUSINESS,
  name: organization?.name ?? name,
  note: organization?.note ?? "",
});

const toPayload = (value: TOrganizationFormValues): IOrganizationInput => ({
  type: value.type,
  name: value.name.trim(),
  note: value.note.trim() || null,
});

/** Para elegir a la encargada en la misma modal (negocio nuevo desde un aporte). */
interface IOwnerChoice {
  users: IUserResource[];
  onUserCreated: (user: IUserResource) => void;
}

interface IOrganizationFormModalProps {
  open: boolean;
  /** La persona encargada ya conocida (desde su ficha), para el subtítulo. */
  ownerName?: string;
  /** Sin `ownerName`: la encargada se elige acá. */
  ownerChoice?: IOwnerChoice;
  /** Sin negocio: nuevo. Con negocio: edición. */
  organization?: IOrganizationResource;
  /** Lo escrito en un buscador, para no volver a tipearlo. */
  initialName?: string;
  /**
   * Guarda y devuelve el guardado; `null` si falló (el error ya salió en un toast). Con
   * `ownerChoice` recibe también a la encargada elegida.
   */
  onSubmit: (payload: IOrganizationInput, ownerUserId: string) => Promise<IOrganizationResource | null>;
  onSaved?: (organization: IOrganizationResource) => void;
  onClose: () => void;
}

/** Un negocio o institución a cargo de una persona: tipo, nombre y una nota. */
export default function OrganizationFormModal({
  open,
  ownerName,
  ownerChoice,
  organization,
  initialName,
  onSubmit,
  onSaved,
  onClose,
}: IOrganizationFormModalProps) {
  const isOwnerChosen = ownerChoice !== undefined;
  const formSchema = useMemo(() => buildFormSchema(isOwnerChosen), [isOwnerChosen]);

  const form = useForm({
    defaultValues: buildDefaults(organization, initialName),
    validators: { onSubmit: formSchema },
    onSubmit: async ({ value }) => {
      const saved = await onSubmit(toPayload(value), value.ownerUserId);
      if (!saved) {
        return;
      }
      onSaved?.(saved);
      onClose();
    },
  });

  const isDirty = useStore(form.store, (state) => state.isDirty);

  useEffect(() => {
    if (open) {
      form.reset(buildDefaults(organization, initialName));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, organization]);

  return (
    <Modal
      isDirty={isDirty}
      open={open}
      title={organization ? "Editar negocio" : "Nuevo negocio"}
      subtitle={ownerName ? `A cargo de ${ownerName}` : undefined}
      width="md"
      onClose={onClose}
      footer={
        <form.Subscribe selector={(state) => state.isSubmitting}>
          {(isSubmitting) => (
            <FormSubmitButtons
              formId={FORM_ID}
              isSubmitting={isSubmitting}
              label={organization ? "Guardar cambios" : "Agregar"}
            />
          )}
        </form.Subscribe>
      }
    >
      <form
        id={FORM_ID}
        onSubmit={(event) => {
          event.preventDefault();
          event.stopPropagation();
          if (!form.state.isSubmitting) {
            form.handleSubmit();
          }
        }}
        className="space-y-4"
      >
        {ownerChoice && (
          <form.Field name="ownerUserId">
            {(field) => (
              <div className="space-y-2">
                <Label htmlFor={field.name}>A cargo de</Label>
                <UserSearch
                  id={field.name}
                  users={ownerChoice.users}
                  value={ownerChoice.users.find((user) => user.id === field.state.value) ?? null}
                  isInvalid={field.state.meta.errors.length > 0}
                  onChange={(user) => field.handleChange(user?.id ?? "")}
                  onCreated={ownerChoice.onUserCreated}
                />
                <FieldError errors={field.state.meta.errors} />
              </div>
            )}
          </form.Field>
        )}

        <form.Field name="type">
          {(field) => (
            <div className="space-y-2">
              <Label id="organization-type-label">Tipo</Label>
              <OptionCards
                labelledBy="organization-type-label"
                options={TYPE_OPTIONS}
                value={field.state.value}
                onChange={field.handleChange}
              />
            </div>
          )}
        </form.Field>

        <form.Field name="name">
          {(field) => (
            <TextField
              id={field.name}
              label="Nombre"
              autoComplete="off"
              maxLength={ORGANIZATION_NAME_MAX_LENGTH}
              placeholder="Ingresa el nombre, p. ej. Bodega Rosita"
              value={field.state.value}
              errors={field.state.meta.errors}
              onBlur={field.handleBlur}
              onValueChange={field.handleChange}
            />
          )}
        </form.Field>

        <form.Field name="note">
          {(field) => (
            <NoteField
              id={field.name}
              maxLength={ORGANIZATION_NOTE_MAX_LENGTH}
              value={field.state.value}
              errors={field.state.meta.errors}
              onBlur={field.handleBlur}
              onChange={field.handleChange}
            />
          )}
        </form.Field>
      </form>
    </Modal>
  );
}
