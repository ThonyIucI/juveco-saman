import { Label } from "@juveco/ui/components/label";
import {
  ARTICLE_CATEGORIES,
  ARTICLE_NAME_LENGTH_MESSAGE,
  ARTICLE_NAME_MAX_LENGTH,
  ARTICLE_NAME_REQUIRED_MESSAGE,
  ARTICLE_UNITS,
  EArticleCategory,
  EArticleUnit,
  type IArticleInput,
  type IArticleResource,
  type TArticleCategory,
  type TArticleUnit,
  articleCategoryLabels,
  articleUnitLabels,
} from "@juveco/shared/articles";
import { useForm, useStore } from "@tanstack/react-form";
import { TriangleAlert } from "lucide-react";
import { useEffect } from "react";
import z from "zod";

import FieldError from "@/common/components/field-error";
import FormSubmitButtons from "@/common/components/form-submit-buttons";
import Modal from "@/common/components/modal";
import Select, { type IOption } from "@/common/components/select";
import TextField from "@/common/components/text-field";
import { useSaveArticle } from "@/modules/contributions/hooks/use-save-article";

const FORM_ID = "article-form";

const CATEGORY_OPTIONS: IOption[] = ARTICLE_CATEGORIES.map((value) => ({ value, label: articleCategoryLabels[value] }));
const UNIT_OPTIONS: IOption[] = ARTICLE_UNITS.map((value) => ({ value, label: articleUnitLabels[value].singular }));

const formSchema = z.object({
  name: z.string().trim().min(1, ARTICLE_NAME_REQUIRED_MESSAGE).max(ARTICLE_NAME_MAX_LENGTH, ARTICLE_NAME_LENGTH_MESSAGE),
  category: z.enum(ARTICLE_CATEGORIES),
  unit: z.enum(ARTICLE_UNITS),
});

type TArticleFormValues = z.input<typeof formSchema>;

const buildDefaults = (article?: IArticleResource, name = ""): TArticleFormValues => ({
  name: article?.name ?? name,
  category: article?.category ?? EArticleCategory.FOOD,
  unit: article?.unit ?? EArticleUnit.UNIT,
});

const toPayload = (value: TArticleFormValues): IArticleInput => ({
  name: value.name.trim(),
  category: value.category,
  unit: value.unit,
});

interface IArticleFormModalProps {
  open: boolean;
  /** Sin artículo: nuevo. Con artículo: corrección. */
  article?: IArticleResource;
  /** Lo escrito en el buscador de la línea. */
  initialName?: string;
  onSaved: (article: IArticleResource) => void;
  onClose: () => void;
}

/**
 * Un artículo del catálogo: nombre, categoría y unidad. Se corrige cuando hubo un error; si ya
 * tiene líneas y cambia la unidad, se avisa que esas cantidades se leerán en la nueva.
 */
export default function ArticleFormModal({ open, article, initialName, onSaved, onClose }: IArticleFormModalProps) {
  const SaveArticle = useSaveArticle();

  const form = useForm({
    defaultValues: buildDefaults(article, initialName),
    validators: { onSubmit: formSchema },
    onSubmit: async ({ value }) => {
      const saved = await SaveArticle.handler(toPayload(value), article);
      if (!saved) {
        return;
      }
      onSaved(saved);
      onClose();
    },
  });

  const isDirty = useStore(form.store, (state) => state.isDirty);
  const unit = useStore(form.store, (state) => state.values.unit);
  const isUnitChanged = article !== undefined && article.usageCount > 0 && unit !== article.unit;

  useEffect(() => {
    if (open) {
      form.reset(buildDefaults(article, initialName));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, article]);

  return (
    <Modal
      isDirty={isDirty}
      open={open}
      title={article ? "Editar artículo" : "Nuevo artículo"}
      width="md"
      onClose={onClose}
      footer={
        <form.Subscribe selector={(state) => state.isSubmitting}>
          {(isSubmitting) => (
            <FormSubmitButtons
              formId={FORM_ID}
              isSubmitting={isSubmitting}
              label={article ? "Guardar cambios" : "Crear"}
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
        <form.Field name="name">
          {(field) => (
            <TextField
              id={field.name}
              label="Nombre"
              autoComplete="off"
              maxLength={ARTICLE_NAME_MAX_LENGTH}
              placeholder="Ingresa el nombre, p. ej. Azúcar"
              value={field.state.value}
              errors={field.state.meta.errors}
              onBlur={field.handleBlur}
              onValueChange={field.handleChange}
            />
          )}
        </form.Field>

        <div className="grid grid-cols-2 gap-4">
          <form.Field name="category">
            {(field) => (
              <div className="space-y-2">
                <Label htmlFor={field.name}>Categoría</Label>
                <Select
                  inputId={field.name}
                  options={CATEGORY_OPTIONS}
                  isSearchable={false}
                  value={CATEGORY_OPTIONS.find((option) => option.value === field.state.value) ?? null}
                  onChange={(option) => option && field.handleChange(option.value as TArticleCategory)}
                />
                <FieldError errors={field.state.meta.errors} />
              </div>
            )}
          </form.Field>

          <form.Field name="unit">
            {(field) => (
              <div className="space-y-2">
                <Label htmlFor={field.name}>Unidad</Label>
                <Select
                  inputId={field.name}
                  options={UNIT_OPTIONS}
                  isSearchable={false}
                  value={UNIT_OPTIONS.find((option) => option.value === field.state.value) ?? null}
                  onChange={(option) => option && field.handleChange(option.value as TArticleUnit)}
                />
                <FieldError errors={field.state.meta.errors} />
              </div>
            )}
          </form.Field>
        </div>

        {isUnitChanged && (
          <p role="status" className="flex items-start gap-2 rounded-lg bg-warning/10 px-3 py-2.5 text-sm text-foreground">
            <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-warning" />
            {article.usageCount === 1
              ? "Ya hay 1 registro con este artículo: su cantidad se leerá en la nueva unidad."
              : `Ya hay ${article.usageCount} registros con este artículo: sus cantidades se leerán en la nueva unidad.`}
          </p>
        )}
      </form>
    </Modal>
  );
}
