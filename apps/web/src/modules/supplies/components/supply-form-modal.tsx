import { Label } from "@juveco/ui/components/label";
import { type IArticleResource, articleUnitLabels } from "@juveco/shared/articles";
import type { IProjectSupplies, ISupplyRow } from "@juveco/shared/supplies";
import { useForm, useStore } from "@tanstack/react-form";
import { useEffect, useState } from "react";

import FieldError from "@/common/components/field-error";
import FieldLabel from "@/common/components/field-label";
import FormSubmitButtons from "@/common/components/form-submit-buttons";
import Modal from "@/common/components/modal";
import { CreatableSelect, type IOption } from "@/common/components/select";
import SolesInput from "@/common/components/soles-input";
import TextField from "@/common/components/text-field";
import ArticleFormModal from "@/modules/contributions/components/article-form-modal";
import { useSaveSupply } from "@/modules/supplies/hooks/use-save-supply";
import { buildSupplyDefaults, supplyFormSchema, toSupplyPayload } from "@/modules/supplies/utils/supply-form";

const FORM_ID = "supply-form";

interface ISupplyFormModalProps {
  open: boolean;
  projectId: string;
  /** Con fila y `supplyId`: edición. Con fila sin `supplyId`: el artículo llegó sin estar en la lista. */
  row?: ISupplyRow;
  articles: IArticleResource[];
  onArticleSaved: (article: IArticleResource) => void;
  onSaved: (supplies: IProjectSupplies) => void;
  onClose: () => void;
}

/* Lo que se escribe junto a la cantidad: «Necesitamos (kg)». */
const withUnit = (label: string, article: IArticleResource | undefined) =>
  article ? `${label} (${articleUnitLabels[article.unit].plural})` : label;

/* «Costo estimado (por kg)»: el costo es por unidad del artículo. */
const priceLabel = (article: IArticleResource | undefined) =>
  article ? `Costo estimado (por ${articleUnitLabels[article.unit].singular})` : "Costo estimado por unidad";

/**
 * Una fila del presupuesto (acordado 2026-12-09): el artículo o servicio, cuánto se necesita,
 * cuánto había de la gestión pasada y su costo unitario estimado. Lo donado y lo comprado se suman
 * solos.
 */
export default function SupplyFormModal({
  open,
  projectId,
  row,
  articles,
  onArticleSaved,
  onSaved,
  onClose,
}: ISupplyFormModalProps) {
  const SaveSupply = useSaveSupply();
  const [articleDraft, setArticleDraft] = useState<string | null>(null);
  const supplyId = row?.supplyId ?? null;

  const form = useForm({
    defaultValues: buildSupplyDefaults(row),
    validators: { onSubmit: supplyFormSchema },
    onSubmit: async ({ value }) => {
      const saved = await SaveSupply.handler(projectId, toSupplyPayload(value), supplyId);
      if (!saved) {
        return;
      }
      onSaved(saved);
      onClose();
    },
  });

  const isDirty = useStore(form.store, (state) => state.isDirty);
  const articleId = useStore(form.store, (state) => state.values.articleId);
  const article = articles.find((entry) => entry.id === articleId);

  useEffect(() => {
    if (open) {
      form.reset(buildSupplyDefaults(row));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, row]);

  const articleOptions: IOption[] = articles.map((entry) => ({
    value: entry.id,
    label: entry.name,
    description: articleUnitLabels[entry.unit].plural,
  }));

  return (
    <>
      <Modal
        isDirty={isDirty}
        open={open}
        title={supplyId ? "Editar del presupuesto" : "Agregar al presupuesto"}
        onClose={onClose}
        footer={
          <form.Subscribe selector={(state) => state.isSubmitting}>
            {(isSubmitting) => (
              <FormSubmitButtons
                formId={FORM_ID}
                isSubmitting={isSubmitting}
                label={supplyId ? "Guardar cambios" : "Agregar"}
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
          <form.Field name="articleId">
            {(field) => (
              <div className="space-y-2">
                <Label htmlFor={field.name}>Artículo</Label>
                <CreatableSelect
                  inputId={field.name}
                  placeholder="Busca o crea"
                  isInvalid={field.state.meta.errors.length > 0}
                  options={articleOptions}
                  value={articleOptions.find((option) => option.value === field.state.value) ?? null}
                  onChange={(option) => field.handleChange(option?.value ?? "")}
                  onCreateOption={(name) => setArticleDraft(name.trim())}
                />
                <FieldError errors={field.state.meta.errors} />
              </div>
            )}
          </form.Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <form.Field name="neededQuantity">
              {(field) => (
                <TextField
                  id={field.name}
                  label={withUnit("Necesitamos", article)}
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
            <form.Field name="initialQuantity">
              {(field) => (
                <TextField
                  id={field.name}
                  label={withUnit("Había", article)}
                  isOptional
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder="Sobrante de la gestión pasada"
                  value={field.state.value}
                  errors={field.state.meta.errors}
                  onBlur={field.handleBlur}
                  onValueChange={field.handleChange}
                />
              )}
            </form.Field>
            <form.Field name="estimatedUnitPrice">
              {(field) => (
                <div className="space-y-2">
                  <FieldLabel htmlFor={field.name} isOptional>
                    {priceLabel(article)}
                  </FieldLabel>
                  <SolesInput
                    id={field.name}
                    placeholder="Ingresa costo"
                    isInvalid={field.state.meta.errors.length > 0}
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={field.handleChange}
                  />
                  <FieldError errors={field.state.meta.errors} />
                </div>
              )}
            </form.Field>
          </div>
        </form>
      </Modal>

      <ArticleFormModal
        open={articleDraft !== null}
        initialName={articleDraft ?? ""}
        onSaved={(saved) => {
          onArticleSaved(saved);
          form.setFieldValue("articleId", saved.id);
        }}
        onClose={() => setArticleDraft(null)}
      />
    </>
  );
}
