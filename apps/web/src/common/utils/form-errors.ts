import type { AnyFormApi } from "@tanstack/react-form";

/**
 * Borra los errores que dejó la validación del formulario en el intento de guardar anterior. Se
 * llama justo antes de `handleSubmit`: el esquema vuelve a correr y pone solo los que siguen.
 *
 * Sin esto, un campo que se escondió después de fallar (el tipo de discapacidad al desmarcar la
 * condición, los medios de vida al dejar de ser jefe(a)…) conserva su error, nadie lo puede
 * corregir y el formulario no guarda nunca.
 */
export const clearFormSubmitErrors = (form: AnyFormApi): void => {
  for (const name of Object.keys(form.state.fieldMeta)) {
    form.setFieldMeta(name as never, (prev) =>
      prev?.errorSourceMap?.onSubmit === "form"
        ? {
            ...prev,
            errorMap: { ...prev.errorMap, onSubmit: undefined },
            errorSourceMap: { ...prev.errorSourceMap, onSubmit: undefined },
          }
        : prev,
    );
  }
};
