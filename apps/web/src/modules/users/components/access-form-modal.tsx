import { Label } from "@juveco/ui/components/label";
import { fullName } from "@juveco/shared/people";
import { ASSIGNABLE_ROLES, EUserRole, isAssignableRole, userRoleLabels } from "@juveco/shared/roles";
import { USER_MIN_PASSWORD_LENGTH, type IUserResource } from "@juveco/shared/users";
import { useForm, useStore } from "@tanstack/react-form";
import { useEffect } from "react";
import z from "zod";

import FieldError from "@/common/components/field-error";
import FormSubmitButtons from "@/common/components/form-submit-buttons";
import Modal from "@/common/components/modal";
import Select, { type IOption } from "@/common/components/select";
import TextField from "@/common/components/text-field";
import PopulatedCenterAccessField from "@/modules/users/components/populated-center-access-field";
import { useGrantAccess } from "@/modules/users/hooks/use-grant-access";

const FORM_ID = "access-form";
const DEFAULTS = { role: EUserRole.ADMIN as string, email: "", password: "", populatedCenterIds: [] as string[] };

/* Administrador o brigadista; el superadmin es solo Thony. */
const ROLE_OPTIONS: IOption[] = ASSIGNABLE_ROLES.map((role) => ({ value: role, label: userRoleLabels[role] }));

const formSchema = z.object({
  role: z.string().refine(isAssignableRole, "Elige el rol"),
  email: z.email("Correo inválido"),
  password: z.string().min(USER_MIN_PASSWORD_LENGTH, "La contraseña debe tener al menos 8 caracteres"),
  populatedCenterIds: z.array(z.string()),
});

interface IAccessFormModalProps {
  /** A quién se le da acceso; `null` cierra la modal. */
  user: IUserResource | null;
  onSaved: (user: IUserResource) => void;
  onClose: () => void;
}

/**
 * Dar acceso a la app (solo el superadmin): el rol, y el correo y la contraseña con los que
 * entrará. La contraseña se ve en claro a propósito: la elige el superadmin y se la pasa.
 */
export default function AccessFormModal({ user, onSaved, onClose }: IAccessFormModalProps) {
  const GrantAccess = useGrantAccess();

  const form = useForm({
    defaultValues: DEFAULTS,
    validators: { onSubmit: formSchema },
    onSubmit: async ({ value }) => {
      if (!user || !isAssignableRole(value.role)) {
        return;
      }
      const saved = await GrantAccess.handler(user.id, {
        role: value.role,
        email: value.email.trim().toLowerCase(),
        password: value.password,
        /* Solo el brigadista se limita a sus pueblos. */
        populatedCenterIds: value.role === EUserRole.BRIGADIST ? value.populatedCenterIds : [],
      });
      if (saved) {
        onSaved(saved);
        onClose();
      }
    },
  });

  const isDirty = useStore(form.store, (state) => state.isDirty);

  useEffect(() => {
    if (user) {
      form.reset(DEFAULTS);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  return (
    <Modal
      isDirty={isDirty}
      open={user !== null}
      title="Dar acceso"
      description={user ? `${fullName(user)} entrará con estos datos. Pásaselos.` : undefined}
      onClose={onClose}
      footer={
        <form.Subscribe selector={(state) => state.isSubmitting}>
          {(isSubmitting) => (
            <FormSubmitButtons formId={FORM_ID} isSubmitting={isSubmitting} label={"Dar acceso"} />
          )}
        </form.Subscribe>
      }
    >
      <form
        id={FORM_ID}
        onSubmit={(event) => {
          event.preventDefault();
          event.stopPropagation();
          /* El botón nunca se apaga: un segundo clic mientras guarda no hace nada. */
          if (!form.state.isSubmitting) {
            form.handleSubmit();
          }
        }}
        className="space-y-4"
      >
        <form.Field name="role">
          {(field) => (
            <div className="space-y-2">
              <Label htmlFor={field.name}>Rol</Label>
              <Select
                inputId={field.name}
                options={ROLE_OPTIONS}
                placeholder="Elige el rol"
                isSearchable={false}
                isInvalid={field.state.meta.errors.length > 0}
                value={ROLE_OPTIONS.find((option) => option.value === field.state.value) ?? null}
                onBlur={field.handleBlur}
                onChange={(option) => field.handleChange(option?.value ?? "")}
              />
              <FieldError errors={field.state.meta.errors} />
            </div>
          )}
        </form.Field>
        <form.Subscribe selector={(state) => state.values.role}>
          {(role) =>
            role === EUserRole.BRIGADIST && (
              <form.Field name="populatedCenterIds">
                {(field) => (
                  <PopulatedCenterAccessField id={field.name} value={field.state.value} onChange={field.handleChange} />
                )}
              </form.Field>
            )
          }
        </form.Subscribe>
        <form.Field name="email">
          {(field) => (
            <TextField
              id={field.name}
              label="Correo"
              type="email"
              inputMode="email"
              autoComplete="off"
              placeholder="Ingresa el correo"
              value={field.state.value}
              errors={field.state.meta.errors}
              onBlur={field.handleBlur}
              onValueChange={field.handleChange}
            />
          )}
        </form.Field>
        <form.Field name="password">
          {(field) => (
            <TextField
              id={field.name}
              label="Contraseña"
              type="text"
              autoComplete="new-password"
              placeholder="Ingresa la contraseña"
              value={field.state.value}
              errors={field.state.meta.errors}
              onBlur={field.handleBlur}
              onValueChange={field.handleChange}
            />
          )}
        </form.Field>
      </form>
    </Modal>
  );
}
