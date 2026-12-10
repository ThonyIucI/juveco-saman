import { Button } from "@juveco/ui/components/button";
import { IconButton } from "@juveco/ui/components/icon-button";
import { Input } from "@juveco/ui/components/input";
import { Label } from "@juveco/ui/components/label";
import { cn } from "@juveco/ui/lib/utils";
import { type IArticleResource, articleUnitLabels } from "@juveco/shared/articles";
import { formatSoles, roundSoles } from "@juveco/shared/money";
import { fullName } from "@juveco/shared/people";
import { EUserRole } from "@juveco/shared/roles";
import { type IPurchaseInput, type IPurchaseResource, PURCHASE_NOTE_MAX_LENGTH } from "@juveco/shared/supplies";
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
import { todayIso } from "@/common/utils/format-date";
import ArticleFormModal from "@/modules/contributions/components/article-form-modal";
import NoteField from "@/modules/contributions/components/note-field";
import {
  buildPurchaseDefaults,
  lineAmountOf,
  newPurchaseLine,
  purchaseFormSchema,
  toPurchasePayload,
} from "@/modules/supplies/utils/supply-form";

const FORM_ID = "purchase-form";

/*
  Las líneas como tabla (Thony, 2026-12-09): en escritorio los nombres de los campos van una vez
  arriba y cada artículo es una fila. En celular no caben cuatro columnas: cada fila lleva su
  etiqueta chica y el artículo ocupa todo el ancho.
*/
const LINE_GRID =
  "grid grid-cols-2 items-start gap-x-3 gap-y-2 px-3 md:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)_6rem_2rem]";
const LINE_LABEL = "text-xs font-normal text-muted-foreground md:sr-only";

const isMember = (user: IUserResource) => user.role === EUserRole.ADMIN || user.role === EUserRole.SUPERADMIN;

interface IPurchaseFormModalProps {
  open: boolean;
  /** Sin compra: nueva. */
  purchase?: IPurchaseResource;
  users: IUserResource[];
  articles: IArticleResource[];
  /** Quien anota: por defecto, quien compró. */
  currentUserId: string;
  onArticleSaved: (article: IArticleResource) => void;
  /**
   * Guarda donde corresponda (el evento o una actividad) y dice si salió bien: así el mismo
   * formulario sirve en el presupuesto y en el resumen de una actividad.
   */
  onSubmit: (payload: IPurchaseInput) => Promise<boolean>;
  onClose: () => void;
}

/**
 * Una compra como boleta (acordado 2026-12-09): fecha, quién compró y una línea por artículo con
 * cantidad y precio unitario. El subtotal y el total se calculan al escribir.
 */
export default function PurchaseFormModal({
  open,
  purchase,
  users,
  articles,
  currentUserId,
  onArticleSaved,
  onSubmit,
  onClose,
}: IPurchaseFormModalProps) {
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
      if (await onSubmit(toPurchasePayload(value))) {
        onClose();
      }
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
          <div className="grid gap-4 sm:grid-cols-2">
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

                <div className="rounded-sm border border-border">
                  <div className={cn(LINE_GRID, "hidden h-9 items-center border-b border-border bg-secondary text-sm font-medium text-foreground md:grid")}>
                    <span>Artículo</span>
                    <span>Cantidad</span>
                    <span>Precio unitario</span>
                    <span className="text-right">Subtotal</span>
                    <span />
                  </div>

                  {linesField.state.value.map((line, index) => {
                    const article = articles.find((entry) => entry.id === line.articleId);
                    const amount = lineAmountOf(line);
                    return (
                      <div key={line.key} className={cn(LINE_GRID, "border-b border-border py-3 last:border-b-0 md:py-2")}>
                        <div className="col-span-2 md:col-span-1">
                          <form.Field name={`lines[${index}].articleId`}>
                            {(field) => (
                              <div className="space-y-1">
                                <Label htmlFor={`${line.key}-article`} className={LINE_LABEL}>
                                  Artículo
                                </Label>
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
                            <div className="space-y-1">
                              <Label htmlFor={`${line.key}-quantity`} className={LINE_LABEL}>
                                Cantidad
                              </Label>
                              <div className="relative">
                                <Input
                                  id={`${line.key}-quantity`}
                                  inputMode="decimal"
                                  autoComplete="off"
                                  placeholder="Cantidad"
                                  aria-invalid={field.state.meta.errors.length > 0}
                                  className={cn("tabular-nums", article && "pr-20")}
                                  value={field.state.value}
                                  onBlur={field.handleBlur}
                                  onChange={(event) => field.handleChange(event.target.value)}
                                />
                                {/* La unidad va dentro del campo: sin etiqueta por fila, aquí se lee «kg», «tarros». */}
                                {article && (
                                  <span
                                    aria-hidden
                                    className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-muted-foreground"
                                  >
                                    {articleUnitLabels[article.unit].plural}
                                  </span>
                                )}
                              </div>
                              <FieldError errors={field.state.meta.errors} />
                            </div>
                          )}
                        </form.Field>
                        <form.Field name={`lines[${index}].unitPrice`}>
                          {(field) => (
                            <div className="space-y-1">
                              <Label htmlFor={`${line.key}-price`} className={LINE_LABEL}>
                                Precio unitario
                              </Label>
                              <SolesInput
                                id={`${line.key}-price`}
                                placeholder="Precio"
                                isInvalid={field.state.meta.errors.length > 0}
                                value={field.state.value}
                                onBlur={field.handleBlur}
                                onChange={field.handleChange}
                              />
                              <FieldError errors={field.state.meta.errors} />
                            </div>
                          )}
                        </form.Field>
                        <p className="flex h-control items-center text-sm text-foreground tabular-nums md:justify-end">
                          <span className="mr-2 text-muted-foreground md:hidden">Subtotal</span>
                          {amount === null ? "-" : formatSoles(amount)}
                        </p>
                        <div className="flex h-control items-center justify-end">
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
                </div>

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
