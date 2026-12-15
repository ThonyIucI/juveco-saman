import { Label } from "@juveco/ui/components/label";
import { Skeleton } from "@juveco/ui/components/skeleton";
import type { IDwellingDetailResource } from "@juveco/shared/dwellings";
import {
  EFamilyRelationship,
  FAMILY_CONTACT_NAME_MAX_LENGTH,
  type IFamilyMemberResource,
  type IFamilyResource,
  NEW_FAMILY,
  familyNameOf,
  formerHeadReviewMessage,
} from "@juveco/shared/families";
import { fullName } from "@juveco/shared/people";
import type { IPersonMatchResource } from "@juveco/shared/user-profiles";
import type { IUserDetailResource } from "@juveco/shared/users";
import { useForm, useStore } from "@tanstack/react-form";
import { CircleCheck, Loader2, Phone } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import FieldError from "@/common/components/field-error";
import FormSubmitButtons from "@/common/components/form-submit-buttons";
import FormTabs from "@/common/components/form-tabs";
import Modal from "@/common/components/modal";
import PhoneInput from "@/common/components/phone-input";
import Select, { type IOption } from "@/common/components/select";
import TextField from "@/common/components/text-field";
import { clearFormSubmitErrors } from "@/common/utils/form-errors";
import { EMPTY_PHONE, buildPersonDefaults, mergeFilledPersonValues } from "@/common/utils/person-form";
import FamilyLivelihoodFields from "@/modules/dwellings/components/family-livelihood-fields";
import MemberFamilyFields from "@/modules/dwellings/components/member-family-fields";
import { useSaveMember } from "@/modules/dwellings/hooks/use-save-member";
import {
  DEFAULT_RELATIONSHIP,
  EMPTY_MEMBER_PERSON,
  type TMemberPersonValues,
  buildEditMemberDefaults,
  contactOf,
  headOf,
  memberPersonSchema,
  toMemberUpdatePayload,
} from "@/modules/dwellings/utils/member-form";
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
} from "@/modules/users/components/person-fields";
import { useDocumentAutofill } from "@/modules/users/hooks/use-document-autofill";
import { useGetUser } from "@/modules/users/hooks/use-get-user";
import { usePersonFormMatches } from "@/modules/users/hooks/use-person-form-matches";

const FORM_ID = "member-form";
const DOCUMENT_INPUT_ID = "documentNumber";
const HEAD_LOCKED_HINT = "Para cambiarlo, actívalo en otra persona";
const MOVE_BLOCKED_HINT = "Para mudarlo, marca antes a otro integrante como jefe(a).";

const memberCountText = (count: number) => `${count} ${count === 1 ? "integrante" : "integrantes"}`;

/*
  Las familias a las que se puede mudar: la suya (marcada «actual»), las demás de la vivienda y una
  nueva. «Nueva familia» no sale si ya es el único de la suya: sería la misma familia con otro id.
*/
const moveOptionsOf = (families: IFamilyResource[], current: IFamilyResource | null): IOption[] => {
  const options = families.map((family) => ({
    value: family.id,
    label:
      family.id === current?.id
        ? `${familyNameOf(headOf(family))} (actual)`
        : `${familyNameOf(headOf(family))} (${memberCountText(family.members.length)})`,
  }));
  const isAlone = (current?.members.length ?? 0) <= 1;
  return isAlone ? options : [...options, { value: NEW_FAMILY, label: "Nueva familia en esta vivienda" }];
};

type TTab = "main" | "extra";
const MAIN_FIELDS = [
  "documentNumber",
  "firstName",
  "paternalLastName",
  "maternalLastName",
  "birthDate",
  "gender",
  "phone",
  "relationship",
] as const;

const focusById = (id: string) => requestAnimationFrame(() => document.getElementById(id)?.focus());

interface IMemberFormModalProps {
  open: boolean;
  /** La vivienda abierta, con sus familias; `null` mientras carga. */
  dwelling: IDwellingDetailResource | null;
  /** Sin integrante: alta. Con integrante: edición. */
  member: IFamilyMemberResource | null;
  /** Al crear: a qué familia va (su id) o `NEW_FAMILY` (entra como jefe de una nueva). Lo decide el botón que la abrió. */
  familyId?: string;
  onSaved: (dwelling: IDwellingDetailResource) => void;
  onClose: () => void;
}

/**
 * Alta o edición de un integrante en **una sola modal densa**, como «Nuevo cliente» de id-pos:
 * pestañas Principales / Adicionales y campos en dos columnas.
 *
 * El DNI va primero y hace de buscador: si la persona ya está registrada, se completan sus datos
 * y se vincula (no se crea otra); si no, se autocompletan los nombres con la consulta de DNI
 * (cuando esté conectada). Al crear, «Guardar y seguir agregando» deja la modal lista para el
 * siguiente de la casa.
 */
export default function MemberFormModal({ open, dwelling, member, familyId, onSaved, onClose }: IMemberFormModalProps) {
  const isEdit = member !== null;
  const families = dwelling?.families ?? [];
  const SaveMember = useSaveMember();
  const GetUser = useGetUser();
  const [tab, setTab] = useState<TTab>("main");
  const [isLoading, setIsLoading] = useState(false);
  /* Al crear: la persona ya registrada que se encontró por su DNI o se eligió por su nombre (se vincula, no se crea). */
  const [linked, setLinked] = useState<IUserDetailResource | null>(null);
  /*
    El DNI con que quedó vinculada. Por nombre puede no tener DNI y recibir el que se escribió:
    cambiarlo después a otro la desvincula, ponérselo por primera vez no.
  */
  const [linkedDocument, setLinkedDocument] = useState("");
  const [isLinking, setIsLinking] = useState(false);
  /* «Es otra persona»: el aviso de nombre repetido ya no sale para ellas. */
  const [dismissedMatchIds, setDismissedMatchIds] = useState<string[]>([]);
  /* «» = la única familia (o una nueva si no hay); un id; o `NEW_FAMILY`. */
  const [familyChoice, setFamilyChoice] = useState("");
  const continueRef = useRef(false);

  const memberFamily = member
    ? (families.find((family) => family.members.some((item) => item.id === member.id)) ?? null)
    : null;
  const isMemberHead = member?.relationship === EFamilyRelationship.HEAD;
  /* Al editar, `familyChoice` arranca en su familia: si cambia, se muda a otra (o a una nueva). */
  const isMoving = isEdit && memberFamily !== null && familyChoice !== memberFamily.id;
  /* Una familia sin integrantes necesita jefe: el primero lo es sí o sí. */
  const isNewFamily = familyChoice === NEW_FAMILY || (!isEdit && families.length === 0);
  const isHeadLocked = isEdit ? (isMoving ? isNewFamily : isMemberHead) : isNewFamily;
  const familyOptions = isEdit ? moveOptionsOf(families, memberFamily) : [];
  /* El jefe de una familia con más integrantes no se muda: primero otro toma su lugar. */
  const isMoveBlocked = isMemberHead && (memberFamily?.members.length ?? 0) > 1;

  const form = useForm({
    defaultValues: EMPTY_MEMBER_PERSON,
    validators: { onSubmit: memberPersonSchema },
    onSubmit: async ({ value }) => {
      const isSaved = await save(value);
      if (!isSaved) {
        return;
      }
      if (continueRef.current) {
        startNext();
        return;
      }
      onClose();
    },
    onSubmitInvalid: () => {
      const hasMainErrors = MAIN_FIELDS.some((name) => (form.getFieldMeta(name)?.errors.length ?? 0) > 0);
      setTab(hasMainErrors ? "main" : "extra");
    },
  });

  /*
    Los campos compartidos esperan un formulario genérico. Con los arreglos (`conditions`,
    `livelihoods`) TanStack tipa `pushFieldValue` de forma que no encaja; los nombres sí coinciden.
  */
  const personForm = form as unknown as TPersonFormApi;
  const isDirty = useStore(form.store, (state) => state.isDirty);
  const documentNumber = useStore(form.store, (state) => state.values.documentNumber);
  const exceptUserId = member?.userId ?? linked?.id;
  const { documentMatch, phoneMatch, nameMatches, isChecking } = usePersonFormMatches(personForm, exceptUserId);
  /*
    RENIEC con un DNI nuevo (al crear, o cambiado al editar); no si ya es de alguien registrado.
    `originalDocument`: el DNI con que se abrió; `null` mientras cargan sus datos.
  */
  const [originalDocument, setOriginalDocument] = useState<string | null>(null);
  const autofill = useDocumentAutofill(personForm, {
    isEnabled: open && !linked && !documentMatch,
    originalDocumentNumber: originalDocument,
  });

  /* `keepDefaultValues`: si no, el siguiente render de `useForm` vuelve a los valores vacíos. */
  const resetTo = (values: TMemberPersonValues) => {
    form.reset(values, { keepDefaultValues: true });
    setTab("main");
    focusById(DOCUMENT_INPUT_ID);
  };

  const emptyValues = (isHead: boolean): TMemberPersonValues => ({ ...EMPTY_MEMBER_PERSON, isHead });

  /* Al abrir: alta en blanco; edición, con los datos del censo de la persona (se piden primero). */
  useEffect(() => {
    if (!open) {
      return;
    }
    setLinked(null);
    setDismissedMatchIds([]);
    setFamilyChoice(member ? (memberFamily?.id ?? "") : (familyId ?? ""));
    setOriginalDocument(member ? null : "");
    if (!member) {
      resetTo(emptyValues(families.length === 0 || familyId === NEW_FAMILY));
      return;
    }
    setIsLoading(true);
    const controller = new AbortController();
    GetUser.handler(member.userId, controller.signal).then((detailed) => {
      if (controller.signal.aborted) {
        return;
      }
      setIsLoading(false);
      if (!detailed) {
        onClose();
        return;
      }
      resetTo(buildEditMemberDefaults(member, memberFamily, detailed));
      setOriginalDocument(detailed.details.documentNumber ?? "");
    });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, member]);

  /*
    Al crear, el DNI busca: si ya hay alguien registrado con ese DNI, se traen sus datos y se
    vincula a esa persona. Si después se cambia el DNI por otro, se desvincula.
  */
  useEffect(() => {
    if (isEdit || !documentMatch || linked?.id === documentMatch.id) {
      return;
    }
    const controller = new AbortController();
    setIsLinking(true);
    GetUser.handler(documentMatch.id, controller.signal).then((detailed) => {
      if (controller.signal.aborted) {
        return;
      }
      setIsLinking(false);
      if (!detailed) {
        return;
      }
      const current = form.state.values;
      setLinked(detailed);
      setLinkedDocument(detailed.details.documentNumber ?? "");
      form.reset({ ...current, ...buildPersonDefaults(detailed) }, { keepDefaultValues: true });
    });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [documentMatch, isEdit]);

  /*
    «Es esta persona» en el aviso de nombre repetido (Thony, 2026-12-14): se vincula como con el
    DNI, pero lo escrito o traído de RENIEC manda; lo vacío conserva su dato. Al guardar se
    actualiza su registro y entra a la familia, sin crear a nadie.
  */
  const chooseSamePerson = async (match: IPersonMatchResource) => {
    setIsLinking(true);
    const detailed = await GetUser.handler(match.id);
    setIsLinking(false);
    if (!detailed) {
      return;
    }
    const current = form.state.values;
    const merged = mergeFilledPersonValues(current, buildPersonDefaults(detailed));
    setLinked(detailed);
    setLinkedDocument(merged.documentNumber);
    form.reset({ ...current, ...merged }, { keepDefaultValues: true });
  };

  const chooseOtherPerson = () =>
    setDismissedMatchIds((previous) => [...previous, ...nameMatches.map((match) => match.id)]);

  /* Vinculada, ya no hay a quién elegir; las descartadas tampoco vuelven a salir. */
  const visibleNameMatches = linked ? [] : nameMatches.filter((match) => !dismissedMatchIds.includes(match.id));

  /*
    Se cambió el DNI de alguien ya registrado: se desvincula y se limpian sus datos (menos el DNI
    nuevo y su lugar en la familia), para que entren los del nuevo DNI.
  */
  useEffect(() => {
    if (!linked || documentNumber === linkedDocument) {
      return;
    }
    const current = form.state.values;
    setLinked(null);
    form.reset(
      {
        ...EMPTY_MEMBER_PERSON,
        documentNumber,
        isHead: current.isHead,
        relationship: current.relationship,
        contactName: current.contactName,
        contactPhone: current.contactPhone,
      },
      { keepDefaultValues: true },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [documentNumber, linked, linkedDocument]);

  /* Al pasar la jefatura a otra persona, el jefe anterior queda como «Otro pariente»: se avisa. */
  const warnFormerHead = (value: TMemberPersonValues) => {
    const targetFamily = familyChoice ? families.find((f) => f.id === familyChoice) : families[0];
    const isTakingOver = value.isHead && !isNewFamily && (isMoving || !isMemberHead);
    const formerHead = isTakingOver ? headOf(targetFamily ?? null) : undefined;
    if (formerHead) {
      toast.info(formerHeadReviewMessage(fullName(formerHead)));
    }
  };

  /*
    Al mudarla de familia: en una nueva es el jefe; en otra, entra como integrante (se puede marcar
    como jefe). El contacto y los medios de vida pasan a ser los de la familia elegida.
  */
  const chooseFamily = (choice: string) => {
    setFamilyChoice(choice);
    const chosen = families.find((family) => family.id === choice) ?? null;
    form.setFieldValue("isHead", choice === NEW_FAMILY || (choice === memberFamily?.id && isMemberHead));
    form.setFieldValue("contactName", chosen?.contact?.name ?? "");
    form.setFieldValue("contactPhone", chosen?.contact?.phone ?? EMPTY_PHONE);
    form.setFieldValue("livelihoods", chosen?.livelihoods ?? []);
    form.setFieldValue("activityType", chosen?.activityType ?? "");
  };

  const save = async (value: TMemberPersonValues): Promise<boolean> => {
    if (!dwelling) {
      return false;
    }
    /* En edición, un DNI que ya es de otra persona no se guarda. */
    if (isEdit && documentMatch) {
      setTab("main");
      toast.error(`«${fullName(documentMatch)}» ya tiene ese DNI.`);
      return false;
    }
    /* El celular no se repite: el aviso ya está bajo el campo. */
    if (phoneMatch) {
      setTab("main");
      toast.error(`«${fullName(phoneMatch)}» ya tiene ese celular.`);
      return false;
    }
    const name = fullName({
      firstName: value.firstName.trim(),
      paternalLastName: value.paternalLastName.trim() || null,
      maternalLastName: value.maternalLastName.trim() || null,
    });
    const payload = toMemberUpdatePayload(value);
    const saved = member
      ? await SaveMember.update(
          dwelling.id,
          member.id,
          { ...payload, familyId: isMoving ? familyChoice : undefined },
          name,
        )
      : await SaveMember.create(
          dwelling.id,
          { ...payload, userId: linked?.id, familyId: familyChoice || undefined, contact: contactOf(value) },
          name,
        );
    if (!saved) {
      return false;
    }
    warnFormerHead(value);
    /* Recién creada la familia: los siguientes van a ella, no a otra nueva. */
    if (familyChoice === NEW_FAMILY) {
      const created = saved.families.find((family) => !families.some((previous) => previous.id === family.id));
      setFamilyChoice(created?.id ?? "");
    }
    onSaved(saved);
    return true;
  };

  /* «Guardar y seguir agregando»: la misma familia, la estrella ya no hace falta. */
  const startNext = () => {
    continueRef.current = false;
    setLinked(null);
    setDismissedMatchIds([]);
    resetTo({ ...emptyValues(false), relationship: DEFAULT_RELATIONSHIP });
  };

  const submitAndContinue = () => {
    continueRef.current = true;
    clearFormSubmitErrors(form);
    form.handleSubmit();
  };

  /* A qué familia va: lo dice el subtítulo, ya no se elige dentro de la modal. */
  const targetFamily = families.find((family) => family.id === familyChoice);
  const subtitle = [dwelling?.code, targetFamily && familyNameOf(headOf(targetFamily))].filter(Boolean).join(" · ");

  return (
    <Modal
      isDirty={isDirty || isMoving}
      open={open}
      title={isEdit ? "Editar integrante" : isNewFamily ? "Nueva familia" : "Nuevo integrante"}
      subtitle={subtitle}
      width="xl"
      onClose={onClose}
      footer={
        <form.Subscribe selector={(state) => state.isSubmitting}>
          {(isSubmitting) => (
            <FormSubmitButtons
              formId={FORM_ID}
              isSubmitting={isSubmitting}
              isChecking={isChecking || isLinking}
              label={isEdit ? "Guardar cambios" : "Guardar"}
              continueLabel="Guardar y seguir agregando"
              onSubmitAndContinue={isEdit ? undefined : submitAndContinue}
            />
          )}
        </form.Subscribe>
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

      {isLoading ? (
        <div aria-busy="true" aria-label="Cargando" className="grid gap-4 sm:grid-cols-2">
          {Array.from({ length: 6 }, (_, index) => (
            <Skeleton key={index} className="h-control w-full rounded-lg" />
          ))}
        </div>
      ) : (
        <form
          id={FORM_ID}
          onSubmit={(event) => {
            event.preventDefault();
            event.stopPropagation();
            /* Mientras busca duplicados o trae a la persona del DNI, un Enter no guarda. */
            if (!form.state.isSubmitting && !isChecking && !isLinking) {
              continueRef.current = false;
              clearFormSubmitErrors(form);
              form.handleSubmit();
            }
          }}
        >
          {/* Principales: DNI primero (busca y autocompleta), nombres, nacimiento, género, celular y su lugar en la familia. */}
          <div hidden={tab !== "main"} className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <PersonDocumentField form={personForm} documentMatch={isEdit ? documentMatch : null} />
              {isLinking && (
                <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                  <Loader2 aria-hidden className="size-4 animate-spin" />
                  Buscando sus datos…
                </p>
              )}
              {!linked && <DocumentLookupStatus isLooking={autofill.isLooking} isFilled={autofill.isFilled} />}
              {linked && !isLinking && (
                <p role="status" className="flex items-center gap-1.5 text-sm font-medium text-success">
                  <CircleCheck aria-hidden className="size-4 shrink-0" />
                  Ya registrado: se completaron sus datos.
                </p>
              )}
            </div>

            <PersonNameFields form={personForm} isFlat />
            <PersonBirthDateField form={personForm} />
            <PersonGenderField form={personForm} />
            <div className="empty:hidden sm:col-span-2">
              <NameMatchesWarning
                nameMatches={isEdit ? nameMatches : visibleNameMatches}
                onChooseSame={isEdit ? undefined : chooseSamePerson}
                onChooseOther={isEdit ? undefined : chooseOtherPerson}
              />
            </div>

            <form.Field name="phone">
              {(field) => (
                <div className="space-y-2">
                  <Label htmlFor={field.name} isOptional>Celular</Label>
                  <PhoneInput
                    id={field.name}
                    icon={Phone}
                    value={field.state.value}
                    isInvalid={field.state.meta.errors.length > 0 || phoneMatch !== null}
                    onBlur={field.handleBlur}
                    onChange={field.handleChange}
                  />
                  <FieldError errors={field.state.meta.errors} />
                  <PhoneMatchWarning phoneMatch={phoneMatch} />
                </div>
              )}
            </form.Field>

            {/* Celular | Jefe(a) de hogar; debajo, el parentesco si no es jefe. */}
            <MemberFamilyFields
              form={personForm}
              isHeadLocked={isHeadLocked}
              headHint={isEdit && isMemberHead && !isMoving ? HEAD_LOCKED_HINT : null}
            />

            {/* Al editar, a qué familia de la vivienda pertenece: se puede mudar a otra o a una nueva. */}
            {familyOptions.length > 1 && (
              <div className="space-y-2">
                <Label htmlFor="memberFamily">Familia</Label>
                <Select
                  inputId="memberFamily"
                  options={familyOptions}
                  isSearchable={false}
                  isDisabled={isMoveBlocked}
                  value={familyOptions.find((option) => option.value === familyChoice) ?? null}
                  onChange={(option) => {
                    if (option) {
                      chooseFamily(option.value);
                    }
                  }}
                />
                {isMoveBlocked && <p className="text-sm text-muted-foreground">{MOVE_BLOCKED_HINT}</p>}
              </div>
            )}
          </div>

          {/* Adicionales: prioridad, contacto alternativo y, si hace falta, otra familia de la casa. */}
          <div hidden={tab !== "extra"} className="space-y-5">
            <PersonConditionFields form={personForm} />
            <FamilyLivelihoodFields form={personForm} />

            <form.Subscribe selector={(state) => state.values.isHead && state.values.phone.number.trim() === ""}>
              {(isContactAsked) =>
                isContactAsked && (
                  <div className="space-y-3 border-t border-border pt-4">
                    <p className="text-sm text-muted-foreground">
                      El jefe(a) no tiene celular. Si un vecino o familiar recibe los avisos, escribe su número y a
                      quién pertenece. Puedes dejarlo vacío.
                    </p>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <form.Field name="contactName">
                        {(field) => (
                          <TextField
                            id={field.name}
                            label="A quién pertenece el número"
                            autoComplete="off"
                            maxLength={FAMILY_CONTACT_NAME_MAX_LENGTH}
                            placeholder="Ingresa el nombre del contacto"
                            value={field.state.value}
                            errors={field.state.meta.errors}
                            onBlur={field.handleBlur}
                            onValueChange={field.handleChange}
                          />
                        )}
                      </form.Field>
                      <form.Field name="contactPhone">
                        {(field) => (
                          <div className="space-y-2">
                            <Label htmlFor={field.name}>Teléfono del contacto</Label>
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
                  </div>
                )
              }
            </form.Subscribe>

          </div>
        </form>
      )}
    </Modal>
  );
}
