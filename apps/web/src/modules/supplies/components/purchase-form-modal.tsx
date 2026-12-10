import { Button } from "@juveco/ui/components/button";
import { IconButton } from "@juveco/ui/components/icon-button";
import { Label } from "@juveco/ui/components/label";
import { type IArticleResource, articleUnitLabels } from "@juveco/shared/articles";
import { formatSoles, roundSoles } from "@juveco/shared/money";
import { fullName } from "@juveco/shared/people";
import { EUserRole } from "@juveco/shared/roles";
import { type IProjectSupplies, type IPurchaseResource, PURCHASE_NOTE_MAX_LENGTH } from "@juveco/shared/supplies";
import type { IUserResource } from "@juveco/shared/users";
import { useForm, useStore } from "@tanstack/react-form";
import { Plus, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import DateField from "@/common/components/date-field";
import FieldError from "@/common/components/field-error";
import FormSubmitButtons from "@/common/components/form-submit-buttons";
import Modal from "@/common/components/modal";
import Select, { CreatableSelect, type IOption } from "@/common/components/select";
import SolesInput from "@/common/components/soles-input";
import TextField from "@/common/components/text-field";
import { todayIso } from "@/common/utils/format-date";
import ArticleFormModal from "@/modules/contributions/components/article-form-modal";
import NoteField from "@/modules/contributions/components/note-field";
import { useSavePurchase } from "@/modules/supplies/hooks/use-save-purchase";
import {
  buildPurchaseDefaults,
  lineAmountOf,
  newPurchaseLine,
  purchaseFormSchema,
  toPurchasePayload,
} from "@/modules/supplies/utils/supply-form";

const FORM_ID = "purchase-form";

/* Vacío en el select = sin actividad. */
const WHOLE_PROJECT_OPTION: IOption = { value: "", label: "Para el proyecto en general" };

const isMember = (user: IUserResource) => user.role === EUserRole.ADMIN || user.role === EUserRole.SUPERADMIN;

interface IPurchaseFormModalProps {
  open: boolean;
  projectId: string;
  activities: { id: string; name: string }[];
  /** Sin compra: nueva. */
  purchase?: IPurchaseResource;
  users: IUserResource[];
  articles: IArticleResource[];
  /** Quien anota: por defecto, quien compró. */
  currentUserId: string;
  onArticleSaved: (article: IArticleResource) => void;
  onSaved: (supplies: IProjectSupplies) => void;
  onClose: () => void;
}

/**
 * Una compra como boleta (acordado 2026-12-09): fecha, quién compró, para qué y una línea por
 * artículo con cantidad y precio unitario. El subtotal y el total se calculan al escribir.
 */
export default function PurchaseFormModal({
  open,
  projectId,
  activities,
  purchase,
  users,
  articles,
  currentUserId,
  onArticleSaved,
  onSaved,
  onClose,
}: IPurchaseFormModalProps) {
  const SavePurchase = useSavePurchase();
  const [articleDraft, setArticleDraft] = useState<{ index: number; name: string } | null>(null);

  /*
    Los valores iniciales llevan una `key` nueva por línea: armarlos en cada render hace que el
    formulario se reinicie sin fin. Se arman una vez por compra.
  */
  const defaults = useMemo(
    () => buildPurchaseDefaults(purchase, todayIso(), currentUserId),
    [purchase, currentUserId],
  );

  const form = useForm({
    defaultValues: defaults,
    validators: { onSubmit: purchaseFormSchema },
    onSubmit: async ({ value }) => {
      const saved = await SavePurchase.handler(projectId, toPurchasePayload(value), purchase?.id ?? null);
      if (!saved) {
        return;
      }
      onSaved(saved);
      onClose();
    },
  });

  const isDirty = useStore(form.store, (state) => state.isDirty);
  const lines = useStore(form.store, (state) => state.values.lines);
  const total = roundSoles(lines.reduce((sum, line) => sum + (lineAmountOf(line) ?? 0), 0));

  useEffect(() => {
    if (open) {
      form.reset(defaults);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, defaults]);

  const memberOptions: IOption[] = users.filter(isMember).map((member) => ({ value: member.id, label: fullName(member) }));
  const activityOptions: IOption[] = [
    WHOLE_PROJECT_OPTION,
    ...activities.map((activity) => ({ value: activity.id, label: activity.name })),
  ];
  const articleOptions: IOption[] = articles.map((article) => ({
    value: article.id,
    label: article.name,
    description: articleUnitLabels[article.unit].plural,
  }));

  return (
    <>
      <Modal
        isDirty={isDirty}
        open={open}
        title={purchase ? "Editar compra" : "Nueva compra"}
        width="xl"
        onClose={onClose}
        footer={
          <form.Subscribe selector={(state) => state.isSubmitting}>
            {(isSubmitting) => (
              <FormSubmitButtons
                formId={FORM_ID}
                isSubmitting={isSubmitting}
                label={purchase ? "Guardar cambios" : "Registrar"}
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
          <div className="grid gap-4 sm:grid-cols-3">
            <form.Field name="purchasedOn">
              {(field) => (
                <div className="space-y-2">
                  <Label htmlFor={field.name}>Fecha</Label>
                  <DateField
                    id={field.name}
                    value={field.state.value}
                    fallbackMonth={todayIso()}
                    isInvalid={field.state.meta.errors.length > 0}
                    onChange={field.handleChange}
                  />
                  <FieldError errors={field.state.meta.errors} />
                </div>
              )}
            </form.Field>
            <form.Field name="purchasedById">
              {(field) => (
                <div className="space-y-2">
                  <Label htmlFor={field.name}>Compró</Label>
                  <Select
                    inputId={field.name}
                    isInvalid={field.state.meta.errors.length > 0}
                    options={memberOptions}
                    value={memberOptions.find((option) => option.value === field.state.value) ?? null}
                    onChange={(option) => field.handleChange(option?.value ?? "")}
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

          <form.Field name="lines" mode="array">
            {(linesField) => (
              <section className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-heading text-sm font-semibold text-foreground">Lo que se compró</h3>
                  <Button type="button" variant="outline" size="sm" onClick={() => linesField.pushValue(newPurchaseLine())}>
                    <Plus />
                    Artículo
                  </Button>
                </div>
                <FieldError errors={linesField.state.meta.errors} />

                {linesField.state.value.map((line, index) => {
                  const article = articles.find((entry) => entry.id === line.articleId);
                  const amount = lineAmountOf(line);
                  return (
                    <div
                      key={line.key}
                      className="grid grid-cols-2 items-start gap-3 rounded-sm border border-border p-3 md:grid-cols-[1.6fr_1fr_1fr_auto_auto]"
                    >
                      <div className="col-span-2 md:col-span-1">
                        <form.Field name={`lines[${index}].articleId`}>
                          {(field) => (
                            <div className="space-y-2">
                              <Label htmlFor={`${line.key}-article`}>Artículo</Label>
                              <CreatableSelect
                                inputId={`${line.key}-article`}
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
                      </div>
                      <form.Field name={`lines[${index}].quantity`}>
                        {(field) => (
                          <TextField
                            id={`${line.key}-quantity`}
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
                      <form.Field name={`lines[${index}].unitPrice`}>
                        {(field) => (
                          <div className="space-y-2">
                            <Label htmlFor={`${line.key}-price`}>Precio unitario</Label>
                            <SolesInput
                              id={`${line.key}-price`}
                              placeholder="Ingresa precio"
                              isInvalid={field.state.meta.errors.length > 0}
                              value={field.state.value}
                              onBlur={field.handleBlur}
                              onChange={field.handleChange}
                            />
                            <FieldError errors={field.state.meta.errors} />
                          </div>
                        )}
                      </form.Field>
                      <div className="space-y-2">
                        <p className="text-sm font-medium text-foreground">Subtotal</p>
                        <p className="flex h-control items-center text-sm text-foreground tabular-nums">
                          {amount === null ? "-" : formatSoles(amount)}
                        </p>
                      </div>
                      <div className="flex h-full items-end justify-end pb-1">
                        <IconButton
                          label="Quitar línea"
                          size="sm"
                          isBordered
                          disabled={linesField.state.value.length === 1}
                          onClick={() => linesField.removeValue(index)}
                        >
                          <Trash2 />
                        </IconButton>
                      </div>
                    </div>
                  );
                })}

                <p className="flex justify-end gap-2 text-sm">
                  <span className="text-muted-foreground">Total</span>
                  <span className="font-heading font-semibold text-foreground tabular-nums">{formatSoles(total)}</span>
                </p>
              </section>
            )}
          </form.Field>

          <form.Field name="note">
            {(field) => (
              <NoteField
                id={field.name}
                maxLength={PURCHASE_NOTE_MAX_LENGTH}
                value={field.state.value}
                errors={field.state.meta.errors}
                onBlur={field.handleBlur}
                onChange={field.handleChange}
              />
            )}
          </form.Field>
        </form>
      </Modal>

      <ArticleFormModal
        open={articleDraft !== null}
        initialName={articleDraft?.name ?? ""}
        onSaved={(saved) => {
          onArticleSaved(saved);
          if (articleDraft) {
            form.setFieldValue(`lines[${articleDraft.index}].articleId`, saved.id);
          }
        }}
        onClose={() => setArticleDraft(null)}
      />
    </>
  );
}
