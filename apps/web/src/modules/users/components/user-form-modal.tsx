import { Input } from "@juveco/ui/components/input";
import { Label } from "@juveco/ui/components/label";
import { Switch } from "@juveco/ui/components/switch";
import { Textarea } from "@juveco/ui/components/textarea";
import { USER_MIN_PASSWORD_LENGTH, type IUserResource } from "@juveco/shared/users";
import { ASSIGNABLE_ROLES, EUserRole, isAssignableRole, userRoleLabels } from "@juveco/shared/roles";
import { wholeCenterZoneOf } from "@juveco/shared/neighborhoods";
import { PERSON_NOTE_MAX_LENGTH, fullName } from "@juveco/shared/people";
import { useForm, useStore } from "@tanstack/react-form";
import { useNavigate, useRouteContext } from "@tanstack/react-router";
import { AtSign, Phone } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import z from "zod";

import FieldError from "@/common/components/field-error";
import FormSubmitButtons from "@/common/components/form-submit-buttons";
import Modal from "@/common/components/modal";
import PhoneInput from "@/common/components/phone-input";
import PlaceFields from "@/common/components/place-fields";
import SegmentedTabs, { type ISegmentedTabOption } from "@/common/components/segmented-tabs";
import Select, { type IOption } from "@/common/components/select";
import TextField from "@/common/components/text-field";
import { clearFormSubmitErrors } from "@/common/utils/form-errors";
import {
  type IPersonInitialValues,
  type TWhatsAppMode,
  USERNAME_INPUT_MAX_LENGTH,
  addConditionDetailIssues,
  buildDetailsDefaults,
  buildPersonDefaults,
  hasDetailsData,
  initialWhatsAppMode,
  mergePersonValues,
  personFormSchema,
  type TPersonFormValues,
  readLastNeighborhood,
  rememberNeighborhood,
  toDetailsPayload,
  toPersonPayload,
} from "@/common/utils/person-form";
import { isInPopulatedCenter, useActivePopulatedCenter } from "@/common/hooks/use-active-populated-center";
import { useCreateUser } from "@/modules/users/hooks/use-create-user";
import { useGetUser } from "@/modules/users/hooks/use-get-user";
import { useDocumentAutofill } from "@/modules/users/hooks/use-document-autofill";
import { usePersonFormMatches } from "@/modules/users/hooks/use-person-form-matches";
import { useUpdateUser } from "@/modules/users/hooks/use-update-user";
import type { IEditAccessPayload, IGrantAccessPayload } from "@/modules/users/services/user.service";

import DuplicatePersonConfirm, {
  type TDuplicateCheck,
  type TDuplicateField,
  duplicateCheckOf,
} from "./duplicate-person-confirm";
import {
  NameMatchesWarning,
  PersonBirthDateField,
  PersonConditionFields,
  DocumentLookupStatus,
  PersonDocumentField,
  PersonGenderField,
  PersonNameFields,
  PhoneMatchWarning,
  type TPersonFormApi,
} from "./person-fields";
import PopulatedCenterAccessField from "./populated-center-access-field";

const FORM_ID = "user-form";
/* Subtítulo pequeño de cada sección del formulario (Principal, Contacto, Prioridad). */
const SECTION_TITLE_CLASS = "text-sm font-semibold text-foreground";

/* Administrador o brigadista; el superadmin es solo Thony. */
const ROLE_OPTIONS: IOption[] = ASSIGNABLE_ROLES.map((role) => ({ value: role, label: userRoleLabels[role] }));

const ACCESS_DEFAULTS = {
  hasAccess: false,
  role: EUserRole.ADMIN as string,
  email: "",
  password: "",
  populatedCenterIds: [] as string[],
};

const sameItems = (first: readonly string[], second: readonly string[]) =>
  first.length === second.length && first.every((item) => second.includes(item));

/*
  Con el switch encendido, el correo es obligatorio. La contraseña también, salvo que ya tenga
  acceso: ahí vacía significa «no cambiarla».
*/
const buildFormSchema = (hasLogin: boolean) =>
  personFormSchema
    .extend({
      hasAccess: z.boolean(),
      role: z.string(),
      email: z.string(),
      password: z.string(),
      populatedCenterIds: z.array(z.string()),
    })
    .superRefine((value, context) => {
      addConditionDetailIssues(value, context);
      if (!value.hasAccess) {
        return;
      }
      if (!isAssignableRole(value.role)) {
        context.addIssue({ code: "custom", path: ["role"], message: "Elige el rol" });
      }
      if (!z.email().safeParse(value.email.trim()).success) {
        context.addIssue({ code: "custom", path: ["email"], message: "Correo inválido" });
      }
      const isPasswordKept = hasLogin && value.password === "";
      if (!isPasswordKept && value.password.length < USER_MIN_PASSWORD_LENGTH) {
        context.addIssue({
          code: "custom",
          path: ["password"],
          message: "La contraseña debe tener al menos 8 caracteres",
        });
      }
    });

type TAccessValues = typeof ACCESS_DEFAULTS;
type TUserFormValues = TPersonFormValues & TAccessValues;

/* Al editar, el switch arranca como está: encendido si ya entra, con su correo y su rol. */
const buildAccessDefaults = (user?: IUserResource): TAccessValues =>
  user?.email
    ? {
        ...ACCESS_DEFAULTS,
        hasAccess: true,
        email: user.email,
        role: user.role,
        populatedCenterIds: [...user.populatedCenterIds],
      }
    : ACCESS_DEFAULTS;

/* Solo el brigadista lleva pueblos; vacío es todos. */
const centersOf = (value: TAccessValues): string[] =>
  value.role === EUserRole.BRIGADIST ? value.populatedCenterIds : [];

/*
  Qué mandar de acceso al editar: nada si no cambió, `null` si se apagó el switch de alguien
  que entraba, o el correo con el rol (y la contraseña si se escribió).
*/
const toEditAccess = (value: TAccessValues, user: IUserResource): IEditAccessPayload | null | undefined => {
  const hasLogin = Boolean(user.email);
  if (!value.hasAccess) {
    return hasLogin ? null : undefined;
  }
  const email = value.email.trim().toLowerCase();
  const password = value.password || undefined;
  const role = isAssignableRole(value.role) ? value.role : undefined;
  const populatedCenterIds = centersOf(value);
  if (
    hasLogin &&
    email === user.email &&
    !password &&
    role === user.role &&
    sameItems(populatedCenterIds, user.populatedCenterIds)
  ) {
    return undefined;
  }
  return { email, password, role, populatedCenterIds };
};

const WHATSAPP_LABELS: Record<TWhatsAppMode, string> = {
  phone: "Número de WhatsApp",
  username: "Usuario de WhatsApp",
};

/* El campo que corresponde a cada modo, para saber a cuál saltar si tiene un error. */
const WHATSAPP_FIELD_BY_MODE = { phone: "phone", username: "whatsappUsername" } as const;

interface IWhatsAppFilled {
  hasPhone: boolean;
  hasUsername: boolean;
}

const buildWhatsAppOptions = ({ hasPhone, hasUsername }: IWhatsAppFilled): ISegmentedTabOption<TWhatsAppMode>[] => [
  { value: "phone", icon: Phone, label: "Número de WhatsApp", hasValue: hasPhone },
  { value: "username", icon: AtSign, label: "Usuario de WhatsApp", hasValue: hasUsername },
];

interface IUserFormModalProps {
  open: boolean;
  /** Sin usuario: alta. Con usuario: edición. */
  user?: IUserResource;
  /** Solo al crear: lo que se escribió en el buscador. */
  initialValues?: IPersonInitialValues;
  /** Solo el superadmin: muestra el switch de acceso a la app (al crear y al editar). */
  canGrantAccess?: boolean;
  onSaved: (user: IUserResource) => void;
  onClose: () => void;
}

/** Alta y edición de una persona: nombres, apellidos, barrio, WhatsApp y una nota. */
export default function UserFormModal({
  open,
  user,
  initialValues,
  canGrantAccess = false,
  onSaved,
  onClose,
}: IUserFormModalProps) {
  const isEdit = Boolean(user);
  const hasLogin = Boolean(user?.email);
  const CreateUser = useCreateUser();
  const UpdateUser = useUpdateUser();
  const GetUser = useGetUser();
  const navigate = useNavigate();
  /* Al editar, los datos del censo llegan aparte: hasta entonces no se mandan (no se pisan). */
  const [areDetailsLoaded, setAreDetailsLoaded] = useState(false);
  /* El DNI que tenía al abrir: RENIEC solo se consulta si se escribe otro. `null` mientras carga. */
  const [originalDocument, setOriginalDocument] = useState<string | null>(null);
  const [whatsappMode, setWhatsappMode] = useState<TWhatsAppMode>("phone");
  /* El administrador con sesión: el último barrio se recuerda por cada uno. */
  const { user: sessionUser } = useRouteContext({ from: "/_app" });
  /* El acceso del superadmin (y el propio) no se cambia desde la app. */
  const canShowAccess =
    canGrantAccess && (!user || (user.role !== EUserRole.SUPERADMIN && user.id !== sessionUser.personId));
  /* «Crear y seguir creando»: guarda y deja el formulario abierto para el siguiente. */
  const keepOpenRef = useRef(false);
  /* Al crear a alguien parecido a una persona ya registrada: qué se pregunta y lo escrito, en espera. */
  const [duplicateCheck, setDuplicateCheck] = useState<TDuplicateCheck | null>(null);
  const [isResolvingDuplicate, setIsResolvingDuplicate] = useState(false);
  const pendingValuesRef = useRef<TUserFormValues | null>(null);

  /* El pueblo elegido en el menú (2026-11-30): una persona nueva arranca ahí. */
  const populatedCenterId = useActivePopulatedCenter();

  /*
    Una persona nueva arranca con el último barrio usado si es del pueblo elegido; si no, con la
    zona del pueblo (si no tiene barrios). Lo que llegue de afuera (el buscador) manda.
  */
  const defaultNeighborhoodId = (): string => {
    const last = readLastNeighborhood(sessionUser.personId);
    if (isInPopulatedCenter(last || null, populatedCenterId)) {
      return last;
    }
    return populatedCenterId ? (wholeCenterZoneOf(populatedCenterId)?.id ?? "") : "";
  };

  const buildCreateValues = (): IPersonInitialValues => ({
    neighborhoodId: defaultNeighborhoodId(),
    ...initialValues,
  });

  /*
    `keepDefaultValues` en cada `reset`: sin él, TanStack Form toma lo puesto como sus nuevos
    valores por defecto y, en el siguiente render, `useForm` los compara con los de las props (sin
    los datos del censo) y los vuelve a pisar. Así se perdían el DNI, la fecha y el género al editar.
  */
  const resetForm = (values?: IPersonInitialValues) => {
    const defaults = buildPersonDefaults(user, values);
    form.reset({ ...defaults, ...buildAccessDefaults(user) }, { keepDefaultValues: true });
    setWhatsappMode(initialWhatsAppMode(defaults));
  };

  /* Pide los datos del censo de quien se edita y los pone en el formulario sin pisar lo escrito. */
  const loadDetails = async (id: string, signal: AbortSignal) => {
    const detailed = await GetUser.handler(id, signal);
    if (signal.aborted || !detailed) {
      return;
    }
    form.reset({ ...form.state.values, ...buildDetailsDefaults(detailed.details) }, { keepDefaultValues: true });
    setOriginalDocument(detailed.details.documentNumber ?? "");
    setAreDetailsLoaded(true);
  };

  /* Después de guardar (crear, editar o actualizar a quien ya existía): cerrar o dejar listo el siguiente. */
  const finish = (saved: IUserResource) => {
    if (!user) {
      rememberNeighborhood(sessionUser.personId, saved.neighborhood?.id);
    }
    onSaved(saved);
    if (keepOpenRef.current) {
      /* El siguiente arranca vacío, con el barrio recién usado (no con lo del buscador). */
      resetForm({ neighborhoodId: defaultNeighborhoodId() });
      return;
    }
    onClose();
  };

  const createNew = async (value: TUserFormValues) => {
    const access: IGrantAccessPayload | undefined =
      canShowAccess && value.hasAccess && isAssignableRole(value.role)
        ? {
            role: value.role,
            email: value.email.trim().toLowerCase(),
            password: value.password,
            populatedCenterIds: centersOf(value),
          }
        : undefined;
    const details = hasDetailsData(value) ? toDetailsPayload(value) : undefined;
    const saved = await CreateUser.handler({ ...toPersonPayload(value), details, access });
    if (saved) {
      finish(saved);
    }
  };

  /*
    «Es la misma persona»: en vez de crear otra, se actualiza la que ya existe con lo escrito (lo
    vacío conserva lo suyo). El acceso solo se toca si se pidió y se puede cambiar el de esa persona.
  */
  const updateExisting = async (existingId: string, value: TUserFormValues) => {
    const existing = await GetUser.handler(existingId);
    if (!existing) {
      return;
    }
    const isPlaceChosen = form.getFieldMeta("neighborhoodId")?.isDirty ?? false;
    const merged = mergePersonValues(value, buildPersonDefaults(existing), isPlaceChosen);
    const canTouchAccess =
      canShowAccess &&
      value.hasAccess &&
      existing.role !== EUserRole.SUPERADMIN &&
      existing.id !== sessionUser.personId;
    const access = canTouchAccess ? toEditAccess(value, existing) : undefined;
    const saved = await UpdateUser.handler(existing.id, {
      ...toPersonPayload(merged),
      details: toDetailsPayload(merged),
      ...(access !== undefined && { access }),
    });
    if (saved) {
      finish(saved);
    }
  };

  const form = useForm({
    defaultValues: { ...buildPersonDefaults(user), ...buildAccessDefaults(user) } as TUserFormValues,
    validators: { onSubmit: buildFormSchema(hasLogin) },
    onSubmit: async ({ value }) => {
      if (!user) {
        /* Al crear, si se parece a alguien ya registrado, primero se pregunta si es la misma persona. */
        const check = duplicateCheckOf({ documentMatch, phoneMatch, nameMatches });
        if (check) {
          pendingValuesRef.current = value;
          setDuplicateCheck(check);
          return;
        }
        await createNew(value);
        return;
      }

      /* Al editar, un DNI o un celular de otra persona no se guarda: el aviso ya está en el campo. */
      if (documentMatch) {
        toast.error(`«${fullName(documentMatch)}» ya tiene ese DNI.`);
        return;
      }
      if (phoneMatch) {
        setWhatsappMode("phone");
        toast.error(`«${fullName(phoneMatch)}» ya tiene ese celular.`);
        return;
      }
      const saved = await UpdateUser.handler(user.id, {
        ...toPersonPayload(value),
        details: areDetailsLoaded ? toDetailsPayload(value) : undefined,
        ...(canShowAccess && { access: toEditAccess(value, user) }),
      });
      if (saved) {
        finish(saved);
      }
    },
    /* Si el error está en el WhatsApp que no se ve, se cambia a ese para mostrarlo. */
    onSubmitInvalid: ({ formApi }) => {
      const hiddenMode: TWhatsAppMode = whatsappMode === "phone" ? "username" : "phone";
      const hiddenErrors = formApi.getFieldMeta(WHATSAPP_FIELD_BY_MODE[hiddenMode])?.errors ?? [];
      const visibleErrors = formApi.getFieldMeta(WHATSAPP_FIELD_BY_MODE[whatsappMode])?.errors ?? [];

      if (hiddenErrors.length > 0 && visibleErrors.length === 0) {
        setWhatsappMode(hiddenMode);
      }
    },
  });

  /*
    Los campos compartidos esperan un formulario genérico. Con los arreglos (`conditions`,
    `livelihoods`) TanStack tipa `pushFieldValue` de forma que no encaja; los nombres sí coinciden.
  */
  const personForm = form as unknown as TPersonFormApi;
  const isDirty = useStore(form.store, (state) => state.isDirty);
  const { documentMatch, phoneMatch, nameMatches, isChecking } = usePersonFormMatches(personForm, user?.id);
  /*
    Con un DNI nuevo (al crear, o cambiado al editar) se autocompleta con RENIEC, salvo que ya sea
    de alguien registrado.
  */
  const autofill = useDocumentAutofill(personForm, {
    isEnabled: open && !documentMatch,
    originalDocumentNumber: originalDocument,
  });

  useEffect(() => {
    if (!open) {
      return;
    }
    resetForm(user ? undefined : buildCreateValues());
    setAreDetailsLoaded(false);
    setOriginalDocument(user ? null : "");
    if (!user) {
      return;
    }
    const controller = new AbortController();
    loadDetails(user.id, controller.signal);
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, user]);

  /* «Ver persona»: lleva a su registro en Usuarios. */
  const viewMatch = (id: string) => {
    onClose();
    navigate({ to: "/usuarios", search: { usuario: id } });
  };

  /* Lo que se responde en la confirmación de persona parecida. */
  const resolveDuplicate = async (run: (value: TUserFormValues) => Promise<void>) => {
    const value = pendingValuesRef.current;
    if (!value || isResolvingDuplicate) {
      return;
    }
    setIsResolvingDuplicate(true);
    await run(value);
    setIsResolvingDuplicate(false);
    setDuplicateCheck(null);
    pendingValuesRef.current = null;
  };

  /* «No es la misma»: se vuelve al formulario, al dato que hay que cambiar. */
  const fixDuplicate = (field: TDuplicateField) => {
    setDuplicateCheck(null);
    pendingValuesRef.current = null;
    if (field === "phone") {
      setWhatsappMode("phone");
    }
    requestAnimationFrame(() => document.getElementById(field)?.focus());
  };

  return (
    <Modal
      isDirty={isDirty}
      open={open}
      title={isEdit ? "Editar usuario" : "Nuevo usuario"}
      width="xl"
      onClose={onClose}
      footer={
        <form.Subscribe selector={(state) => state.isSubmitting}>
          {(isSubmitting) => (
            <FormSubmitButtons
              formId={FORM_ID}
              isSubmitting={isSubmitting}
              isChecking={isChecking}
              label={isEdit ? "Guardar cambios" : "Crear"}
              onSubmitAndContinue={
                isEdit
                  ? undefined
                  : () => {
                      keepOpenRef.current = true;
                      clearFormSubmitErrors(form);
                      form.handleSubmit();
                    }
              }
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
          /* Enter o el botón principal: guarda y cierra. «Crear y seguir creando» no pasa por acá. */
          keepOpenRef.current = false;
          /* Un segundo clic mientras guarda, o un Enter mientras busca duplicados, no hace nada. */
          if (!form.state.isSubmitting && !isChecking) {
            clearFormSubmitErrors(form);
            form.handleSubmit();
          }
        }}
        className="space-y-4"
      >
        <div className="space-y-4">
        <p className={SECTION_TITLE_CLASS}>Principal</p>
        <PersonNameFields form={personForm} />

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <PersonDocumentField form={personForm} documentMatch={documentMatch} onViewMatch={viewMatch} />
            <DocumentLookupStatus isLooking={autofill.isLooking} isFilled={autofill.isFilled} />
          </div>
          <PersonBirthDateField form={personForm} />
        </div>
        <NameMatchesWarning nameMatches={nameMatches} onViewMatch={viewMatch} />

        <div className="grid gap-4 sm:grid-cols-2">
          <PersonGenderField form={personForm} />
          {/* Centro poblado y, en Samán, el barrio (2026-11-30). */}
          <form.Field name="neighborhoodId">
            {(field) => (
              <PlaceFields
                id={field.name}
                isOptional
                /* Va al lado del género: si aparece el barrio, ocupa toda su fila. */
                isRowStart={false}
                defaultPopulatedCenterId={isEdit ? undefined : (populatedCenterId ?? undefined)}
                value={field.state.value}
                errors={field.state.meta.errors}
                onBlur={field.handleBlur}
                onChange={field.handleChange}
              />
            )}
          </form.Field>
        </div>
        </div>

        <div className="space-y-4 border-t border-border pt-4">
          <p className={SECTION_TITLE_CLASS}>Contacto</p>
          {/* Un solo campo: número o usuario de WhatsApp. El otro no se borra al cambiar. */}
          <form.Subscribe
            selector={(state) => ({
              hasPhone: state.values.phone.number !== "",
              hasUsername: state.values.whatsappUsername.trim() !== "",
            })}
          >
            {({ hasPhone, hasUsername }) => (
              <div className="space-y-2">
                {/* Mismo alto que el label de Barrio: los tabs no empujan el campo hacia abajo. */}
                <div className="flex h-5 items-center justify-between gap-2">
                  <Label htmlFor={WHATSAPP_FIELD_BY_MODE[whatsappMode]} isOptional>
                    {WHATSAPP_LABELS[whatsappMode]}
                  </Label>
                  <SegmentedTabs
                    className="-my-1.5"
                    label="Cómo se escribe el WhatsApp"
                    options={buildWhatsAppOptions({ hasPhone, hasUsername })}
                    value={whatsappMode}
                    onChange={setWhatsappMode}
                  />
                </div>

                {whatsappMode === "phone" ? (
                  <form.Field name="phone">
                    {(field) => (
                      <>
                        <PhoneInput
                          id={field.name}
                          value={field.state.value}
                          isInvalid={field.state.meta.errors.length > 0 || phoneMatch !== null}
                          onBlur={field.handleBlur}
                          onChange={field.handleChange}
                        />
                        <FieldError errors={field.state.meta.errors} />
                        <PhoneMatchWarning phoneMatch={phoneMatch} onViewMatch={viewMatch} />
                      </>
                    )}
                  </form.Field>
                ) : (
                  <form.Field name="whatsappUsername">
                    {(field) => (
                      <>
                        <Input
                          id={field.name}
                          name={field.name}
                          autoCapitalize="none"
                          autoCorrect="off"
                          spellCheck={false}
                          maxLength={USERNAME_INPUT_MAX_LENGTH}
                          placeholder="Ingresa el usuario de WhatsApp"
                          aria-invalid={field.state.meta.errors.length > 0}
                          value={field.state.value}
                          onBlur={field.handleBlur}
                          onChange={(event) => field.handleChange(event.target.value)}
                        />
                        <FieldError errors={field.state.meta.errors} />
                      </>
                    )}
                  </form.Field>
                )}
              </div>
            )}
          </form.Subscribe>
        </div>

        {/*
          Prioridad (daños, condiciones) es del censo: al registrar a alguien fuera del censo
          (un aportante, un delegado) no se pide (Thony, 2026-12-09). Al editar sigue, para no
          esconder lo que ya se anotó en el censo.
        */}
        {isEdit && (
          <div className="space-y-4 border-t border-border pt-4">
            <p className={SECTION_TITLE_CLASS}>Prioridad</p>
            <PersonConditionFields form={personForm} />
          </div>
        )}

        {canShowAccess && (
          <div className="space-y-4 border-y border-border py-4">
            <form.Field name="hasAccess">
              {(field) => (
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <Label htmlFor={field.name} className="font-semibold">
                      {isEdit ? "Acceso a la app" : "Crear usuario"}
                    </Label>
                    {/* Apagarlo a quien ya entra le quita el acceso al guardar. */}
                    <p className="text-sm text-muted-foreground">
                      {hasLogin && !field.state.value
                        ? "Al quitar el acceso ya no podrá entrar"
                        : "Puede usar el sistema según su rol"}
                    </p>
                  </div>
                  <Switch
                    id={field.name}
                    checked={field.state.value}
                    onCheckedChange={field.handleChange}
                  />
                </div>
              )}
            </form.Field>

            <form.Subscribe selector={(state) => state.values.hasAccess}>
              {(hasAccess) =>
                hasAccess && (
                  <div className="grid gap-4 sm:grid-cols-2">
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
                          label={hasLogin ? "Nueva contraseña" : "Contraseña"}
                          isOptional={hasLogin}
                          type="text"
                          autoComplete="new-password"
                          placeholder={hasLogin ? "Ingresa la nueva contraseña" : "Ingresa la contraseña"}
                          value={field.state.value}
                          errors={field.state.meta.errors}
                          onBlur={field.handleBlur}
                          onValueChange={field.handleChange}
                        />
                      )}
                    </form.Field>
                    <form.Field name="role">
                      {(field) => (
                        <div className="space-y-2">
                          <Label htmlFor={field.name}>Rol</Label>
                          <Select
                            inputId={field.name}
                            options={ROLE_OPTIONS}
                            placeholder="Elige el rol"
                            isSearchable={false}
                            value={ROLE_OPTIONS.find((option) => option.value === field.state.value) ?? null}
                            onBlur={field.handleBlur}
                            onChange={(option) => field.handleChange(option?.value ?? "")}
                          />
                          <FieldError errors={field.state.meta.errors} />
                        </div>
                      )}
                    </form.Field>
                    {/* Solo el brigadista se limita a sus pueblos; sin ninguno marcado, ve todos. */}
                    <form.Subscribe selector={(state) => state.values.role}>
                      {(role) =>
                        role === EUserRole.BRIGADIST && (
                          <form.Field name="populatedCenterIds">
                            {(field) => (
                              <PopulatedCenterAccessField
                                id={field.name}
                                className="sm:col-span-2"
                                value={field.state.value}
                                onChange={field.handleChange}
                              />
                            )}
                          </form.Field>
                        )
                      }
                    </form.Subscribe>
                  </div>
                )
              }
            </form.Subscribe>
          </div>
        )}

        <form.Field name="note">
          {(field) => (
            <div className="space-y-2">
              <Label htmlFor={field.name} isOptional>Nota</Label>
              <Textarea
                id={field.name}
                name={field.name}
                rows={3}
                maxLength={PERSON_NOTE_MAX_LENGTH}
                placeholder="Ingresa una nota"
                aria-invalid={field.state.meta.errors.length > 0}
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(event) => field.handleChange(event.target.value)}
                className="min-h-24 rounded-lg border border-field-border bg-field px-4 py-3 dark:bg-field text-sm font-medium focus-visible:ring-4 focus-visible:ring-ring/30 md:text-sm"
              />
              <FieldError errors={field.state.meta.errors} />
            </div>
          )}
        </form.Field>
      </form>

      <DuplicatePersonConfirm
        check={duplicateCheck}
        loading={isResolvingDuplicate}
        onUseExisting={(id) => resolveDuplicate((value) => updateExisting(id, value))}
        onCreateNew={() => resolveDuplicate(createNew)}
        onFix={fixDuplicate}
      />
    </Modal>
  );
}
