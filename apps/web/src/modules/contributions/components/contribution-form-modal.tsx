import { Button } from "@juveco/ui/components/button";
import { Checkbox } from "@juveco/ui/components/checkbox";
import { IconButton } from "@juveco/ui/components/icon-button";
import { Label } from "@juveco/ui/components/label";
import { EPaymentMethod, type TPaymentMethod, paymentMethodLabels } from "@juveco/shared/activity-item-payments";
import { type IArticleResource, articleUnitLabels } from "@juveco/shared/articles";
import {
  CONTRIBUTION_NOTE_MAX_LENGTH,
  EContributionStatus,
  type IContributionResource,
  PENDING_LETTER_STATUSES,
  type TContributionStatus,
  contributionStatusLabels,
} from "@juveco/shared/contributions";
import type { IOrganizationResource } from "@juveco/shared/organizations";
import { fullName } from "@juveco/shared/people";
import { EUserRole } from "@juveco/shared/roles";
import type { IUserResource } from "@juveco/shared/users";
import { useForm, useStore } from "@tanstack/react-form";
import { Banknote, Package, Plus, Smartphone, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import ButtonGroup, { type IButtonGroupOption } from "@/common/components/button-group";
import DateField from "@/common/components/date-field";
import FieldError from "@/common/components/field-error";
import FormSubmitButtons from "@/common/components/form-submit-buttons";
import Modal from "@/common/components/modal";
import Select, { CreatableSelect, type IOption } from "@/common/components/select";
import SolesInput from "@/common/components/soles-input";
import TextField from "@/common/components/text-field";
import { todayIso } from "@/common/utils/format-date";
import { useSaveContribution } from "@/modules/contributions/hooks/use-save-contribution";
import { useUserOrganizations } from "@/modules/contributions/hooks/use-user-organizations";
import {
  ELineKind,
  type IContributorIds,
  buildContributionDefaults,
  contributionFormSchema,
  newLineDraft,
  toContributionPayload,
} from "@/modules/contributions/utils/contribution-form";

import ArticleFormModal from "./article-form-modal";
import ContributorSearch, { type TContributor } from "./contributor-search";
import NoteField from "./note-field";
import OrganizationFormModal from "./organization-form-modal";

const FORM_ID = "contribution-form";

/* Vacío en el select = sin actividad. */
const WHOLE_PROJECT_OPTION: IOption = { value: "", label: "Para el proyecto en general" };

const METHOD_OPTIONS: IButtonGroupOption<TPaymentMethod>[] = [
  { value: EPaymentMethod.YAPE, label: paymentMethodLabels.YAPE, icon: Smartphone },
  { value: EPaymentMethod.CASH, label: paymentMethodLabels.CASH, icon: Banknote },
];

const STATUS_OPTIONS: IOption[] = PENDING_LETTER_STATUSES.map((status) => ({
  value: status,
  label: contributionStatusLabels[status],
}));

const isMember = (user: IUserResource) => user.role === EUserRole.ADMIN || user.role === EUserRole.SUPERADMIN;

interface IContributionFormModalProps {
  open: boolean;
  projectId: string;
  /** Las actividades del proyecto, para un aporte que es de una de ellas. */
  activities: { id: string; name: string }[];
  /** Sin aporte: nuevo. Con aporte: edición, también para anotar lo que llegó de un oficio. */
  contribution?: IContributionResource;
  /** Solo al crear: quien apoya ya elegido (el «+» de su fila). */
  contributor?: IContributorIds;
  users: IUserResource[];
  /** Todos los negocios, para buscarlos junto con las personas. */
  organizations: IOrganizationResource[];
  articles: IArticleResource[];
  /** Quien anota: por defecto, quien recibe cada línea. */
  currentUserId: string;
  onUserCreated: (user: IUserResource) => void;
  onOrganizationSaved: (organization: IOrganizationResource) => void;
  onArticleSaved: (article: IArticleResource) => void;
  onSaved: (contribution: IContributionResource) => void;
  onClose: () => void;
}

/**
 * Un aporte (acordado 2026-12-09): quién apoya (una persona o un negocio, que ya trae a su
 * encargada), si fue con oficio y lo que llegó, una línea por cosa. Con oficio y sin nada recibido se elige en qué va;
 * con líneas queda «Recibido». El tipo de línea (dinero o artículo) se elige al agregarla.
 */
/* Lo elegido en el formulario, armado desde las listas cargadas. */
const contributorOf = (
  users: IUserResource[],
  organizations: IOrganizationResource[],
  userId: string,
  organizationId: string,
): TContributor | null => {
  const organization = organizationId ? organizations.find((entry) => entry.id === organizationId) : undefined;
  if (organization) {
    const owner = users.find((user) => user.id === organization.ownerUserId) ?? null;
    return { kind: "ORGANIZATION", organization, owner };
  }
  const user = userId ? users.find((entry) => entry.id === userId) : undefined;
  return user ? { kind: "PERSON", user } : null;
};

export default function ContributionFormModal({
  open,
  projectId,
  activities,
  contribution,
  contributor: initialContributor,
  users,
  organizations,
  articles,
  currentUserId,
  onUserCreated,
  onOrganizationSaved,
  onArticleSaved,
  onSaved,
  onClose,
}: IContributionFormModalProps) {
  const SaveContribution = useSaveContribution();
  const SaveOrganization = useUserOrganizations();
  const [organizationDraft, setOrganizationDraft] = useState<string | null>(null);
  const [articleDraft, setArticleDraft] = useState<{ index: number; name: string } | null>(null);

  const form = useForm({
    defaultValues: buildContributionDefaults(contribution, initialContributor),
    validators: { onSubmit: contributionFormSchema },
    onSubmit: async ({ value }) => {
      const saved = await SaveContribution.handler(projectId, toContributionPayload(value), contribution);
      if (!saved) {
        return;
      }
      onSaved(saved);
      onClose();
    },
  });

  const isDirty = useStore(form.store, (state) => state.isDirty);
  const userId = useStore(form.store, (state) => state.values.userId);
  const organizationId = useStore(form.store, (state) => state.values.organizationId);
  const hasLetter = useStore(form.store, (state) => state.values.hasLetter);
  const lineCount = useStore(form.store, (state) => state.values.lines.length);

  useEffect(() => {
    if (open) {
      form.reset(buildContributionDefaults(contribution, initialContributor));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, contribution, initialContributor]);

  const members = useMemo(() => users.filter(isMember), [users]);
  const memberOptions: IOption[] = members.map((member) => ({ value: member.id, label: fullName(member) }));
  const activityOptions: IOption[] = [
    WHOLE_PROJECT_OPTION,
    ...activities.map((activity) => ({ value: activity.id, label: activity.name })),
  ];
  const articleOptions: IOption[] = articles.map((article) => ({
    value: article.id,
    label: article.name,
    description: articleUnitLabels[article.unit].plural,
  }));
  const contributor = contributorOf(users, organizations, userId, organizationId);

  const chooseContributor = (chosen: TContributor | null) => {
    form.setFieldValue("userId", chosen?.kind === "PERSON" ? chosen.user.id : "");
    form.setFieldValue("organizationId", chosen?.kind === "ORGANIZATION" ? chosen.organization.id : "");
  };

  const addLine = (kind: ELineKind) =>
    form.pushFieldValue("lines", newLineDraft(kind, todayIso(), currentUserId));

  return (
    <>
      <Modal
        isDirty={isDirty}
        open={open}
        title={contribution ? "Editar aporte" : "Nuevo aporte"}
        width="xl"
        onClose={onClose}
        footer={
          <form.Subscribe selector={(state) => state.isSubmitting}>
            {(isSubmitting) => (
              <FormSubmitButtons
                formId={FORM_ID}
                isSubmitting={isSubmitting}
                label={contribution ? "Guardar cambios" : "Registrar"}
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
          <div className="grid gap-4 sm:grid-cols-2">
            <form.Field name="userId">
              {(field) => (
                <div className="space-y-2">
                  <Label htmlFor={field.name}>Quién apoya</Label>
                  <ContributorSearch
                    id={field.name}
                    users={users}
                    organizations={organizations}
                    value={contributor}
                    isInvalid={field.state.meta.errors.length > 0}
                    onChange={chooseContributor}
                    onUserCreated={onUserCreated}
                    onStartCreateOrganization={setOrganizationDraft}
                  />
                  <FieldError errors={field.state.meta.errors} />
                </div>
              )}
            </form.Field>

            <form.Field name="activityId">
              {(field) => (
                <div className="space-y-2">
                  <Label htmlFor={field.name}>Para</Label>
                  <Select
                    inputId={field.name}
                    isSearchable={false}
                    options={activityOptions}
                    value={activityOptions.find((option) => option.value === field.state.value) ?? WHOLE_PROJECT_OPTION}
                    onChange={(option) => field.handleChange(option?.value ?? "")}
                  />
                </div>
              )}
            </form.Field>
          </div>

          <form.Field name="hasLetter">
            {(field) => (
              <Label className="flex w-fit cursor-pointer items-center gap-2">
                <Checkbox checked={field.state.value} onCheckedChange={(checked) => field.handleChange(checked)} />
                Con oficio
              </Label>
            )}
          </form.Field>

          {hasLetter && (
            <div className="grid gap-4 sm:grid-cols-2">
              <form.Field name="followerId">
                {(field) => (
                  <div className="space-y-2">
                    <Label htmlFor={field.name} isOptional>
                      Seguimiento
                    </Label>
                    <Select
                      inputId={field.name}
                      isClearable
                      placeholder="Elige quién le hace seguimiento"
                      options={memberOptions}
                      value={memberOptions.find((option) => option.value === field.state.value) ?? null}
                      onChange={(option) => field.handleChange(option?.value ?? "")}
                    />
                  </div>
                )}
              </form.Field>

              {/* Con algo recibido el estado es «Recibido» y no se elige. */}
              <form.Field name="status">
                {(field) => (
                  <div className="space-y-2">
                    <Label htmlFor={field.name}>Estado del oficio</Label>
                    {lineCount > 0 ? (
                      <p className="flex h-control items-center text-sm font-medium text-foreground">
                        {contributionStatusLabels[EContributionStatus.RECEIVED]}
                      </p>
                    ) : (
                      <Select
                        inputId={field.name}
                        isSearchable={false}
                        options={STATUS_OPTIONS}
                        value={STATUS_OPTIONS.find((option) => option.value === field.state.value) ?? null}
                        onChange={(option) => option && field.handleChange(option.value as TContributionStatus)}
                      />
                    )}
                    <FieldError errors={field.state.meta.errors} />
                  </div>
                )}
              </form.Field>
            </div>
          )}

          <form.Field name="lines" mode="array">
            {(linesField) => (
              <section className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-heading text-sm font-semibold text-foreground">Lo que llegó</h3>
                  <div className="flex gap-2">
                    <Button type="button" variant="outline" size="sm" onClick={() => addLine(ELineKind.MONEY)}>
                      <Plus />
                      Dinero
                    </Button>
                    <Button type="button" variant="outline" size="sm" onClick={() => addLine(ELineKind.ARTICLE)}>
                      <Plus />
                      Artículo
                    </Button>
                  </div>
                </div>

                {linesField.state.value.length === 0 && (
                  <p className="text-sm text-muted-foreground">
                    {hasLetter
                      ? "Todavía no llega nada. Cuando llegue, agrégalo acá."
                      : "Agrega lo que llegó: dinero o un artículo (también trabajo, como «Mano de obra»)."}
                  </p>
                )}
                <FieldError errors={linesField.state.meta.errors} />

                {linesField.state.value.map((line, index) => {
                  const isMoney = line.kind === ELineKind.MONEY;
                  const article = articles.find((entry) => entry.id === line.articleId);
                  return (
                    <div key={line.key} className="space-y-3 rounded-sm border border-border p-3">
                      <div className="flex items-center justify-between gap-2">
                        <p className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                          {isMoney ? (
                            <Banknote aria-hidden className="size-4 text-success" />
                          ) : (
                            <Package aria-hidden className="size-4 text-muted-foreground" />
                          )}
                          {isMoney ? "Dinero" : "Artículo"}
                        </p>
                        <IconButton
                          label="Quitar línea"
                          size="sm"
                          isBordered
                          onClick={() => linesField.removeValue(index)}
                        >
                          <Trash2 />
                        </IconButton>
                      </div>

                      {/* En escritorio los cuatro campos en una fila; «Cómo llegó» un poco más ancho por sus dos botones. */}
                      <div className="grid grid-cols-2 gap-3 md:grid-cols-[1fr_1.3fr_1fr_1fr]">
                        {isMoney ? (
                          <>
                            <form.Field name={`lines[${index}].quantity`}>
                              {(field) => (
                                <div className="space-y-2">
                                  <Label htmlFor={`line-${line.key}-amount`}>Monto</Label>
                                  <SolesInput
                                    id={`line-${line.key}-amount`}
                                    placeholder="Ingresa monto"
                                    isInvalid={field.state.meta.errors.length > 0}
                                    value={field.state.value}
                                    onBlur={field.handleBlur}
                                    onChange={field.handleChange}
                                  />
                                  <FieldError errors={field.state.meta.errors} />
                                </div>
                              )}
                            </form.Field>
                            <form.Field name={`lines[${index}].method`}>
                              {(field) => (
                                <div className="space-y-2">
                                  <Label id={`line-${line.key}-method`}>Cómo llegó</Label>
                                  <ButtonGroup
                                    labelledBy={`line-${line.key}-method`}
                                    options={METHOD_OPTIONS}
                                    value={field.state.value}
                                    onChange={field.handleChange}
                                  />
                                </div>
                              )}
                            </form.Field>
                          </>
                        ) : (
                          <>
                            <form.Field name={`lines[${index}].articleId`}>
                              {(field) => (
                                <div className="space-y-2">
                                  <Label htmlFor={`line-${line.key}-article`}>Artículo</Label>
                                  <CreatableSelect
                                    inputId={`line-${line.key}-article`}
                                    placeholder="Busca o crea"
                                    isInvalid={field.state.meta.errors.length > 0}
                                    options={articleOptions}
                                    value={articleOptions.find((option) => option.value === field.state.value) ?? null}
                                    onChange={(option) => field.handleChange(option?.value ?? "")}
                                    onCreateOption={(name) => setArticleDraft({ index, name: name.trim() })}
                                  />
                                  <FieldError errors={field.state.meta.errors} />
                                </div>
                              )}
                            </form.Field>
                            <form.Field name={`lines[${index}].quantity`}>
                              {(field) => (
                                <TextField
                                  id={`line-${line.key}-quantity`}
                                  label={`Cantidad${article ? ` (${articleUnitLabels[article.unit].plural})` : ""}`}
                                  inputMode="decimal"
                                  autoComplete="off"
                                  placeholder="Ingresa cantidad"
                                  value={field.state.value}
                                  errors={field.state.meta.errors}
                                  onBlur={field.handleBlur}
                                  onValueChange={field.handleChange}
                                />
                              )}
                            </form.Field>
                          </>
                        )}

                        <form.Field name={`lines[${index}].receivedOn`}>
                          {(field) => (
                            <div className="space-y-2">
                              <Label htmlFor={`line-${line.key}-date`}>Llegó el</Label>
                              <DateField
                                id={`line-${line.key}-date`}
                                value={field.state.value}
                                fallbackMonth={todayIso()}
                                isInvalid={field.state.meta.errors.length > 0}
                                onChange={field.handleChange}
                              />
                              <FieldError errors={field.state.meta.errors} />
                            </div>
                          )}
                        </form.Field>
                        <form.Field name={`lines[${index}].receivedById`}>
                          {(field) => (
                            <div className="space-y-2">
                              <Label htmlFor={`line-${line.key}-receiver`}>Lo recibió</Label>
                              <Select
                                inputId={`line-${line.key}-receiver`}
                                isInvalid={field.state.meta.errors.length > 0}
                                options={memberOptions}
                                value={memberOptions.find((option) => option.value === field.state.value) ?? null}
                                onChange={(option) => field.handleChange(option?.value ?? "")}
                              />
                              <FieldError errors={field.state.meta.errors} />
                            </div>
                          )}
                        </form.Field>
                      </div>
                    </div>
                  );
                })}
              </section>
            )}
          </form.Field>

          <form.Field name="note">
            {(field) => (
              <NoteField
                id={field.name}
                maxLength={CONTRIBUTION_NOTE_MAX_LENGTH}
                value={field.state.value}
                errors={field.state.meta.errors}
                onBlur={field.handleBlur}
                onChange={field.handleChange}
              />
            )}
          </form.Field>
        </form>
      </Modal>

      <OrganizationFormModal
        open={organizationDraft !== null}
        ownerChoice={{ users, onUserCreated }}
        initialName={organizationDraft ?? ""}
        onSubmit={(payload, ownerUserId) => SaveOrganization.saveHandler(ownerUserId, payload)}
        onSaved={(organization) => {
          onOrganizationSaved(organization);
          form.setFieldValue("userId", "");
          form.setFieldValue("organizationId", organization.id);
        }}
        onClose={() => setOrganizationDraft(null)}
      />

      <ArticleFormModal
        open={articleDraft !== null}
        initialName={articleDraft?.name ?? ""}
        onSaved={(article) => {
          onArticleSaved(article);
          if (articleDraft) {
            form.setFieldValue(`lines[${articleDraft.index}].articleId`, article.id);
          }
        }}
        onClose={() => setArticleDraft(null)}
      />
    </>
  );
}
