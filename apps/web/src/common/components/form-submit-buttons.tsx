import { Button } from "@juveco/ui/components/button";
import { Loader2 } from "lucide-react";

interface IFormSubmitButtonsProps {
  formId: string;
  isSubmitting: boolean;
  /** El botón principal: «Crear», «Guardar cambios», «Registrar pago»… */
  label: string;
  /** Solo al crear: muestra «Crear y seguir creando», que guarda y deja el formulario abierto. */
  onSubmitAndContinue?: () => void;
  /** Texto del botón de «seguir»; por defecto «Crear y seguir creando». */
  continueLabel?: string;
  /**
   * Algo pendiente antes de poder guardar (p. ej. buscar si la persona ya existe): los dos botones
   * se desactivan con su indicador, para no mandar nada que choque con lo que está por llegar.
   */
  isChecking?: boolean;
}

/**
 * Pie de los formularios en modal (Thony, 2026-11-08): sin «Cancelar», para eso está la ✕.
 * Al crear van «Crear y seguir creando» (secundario) y «Crear» (primary), como en id-pos.
 */
export default function FormSubmitButtons({
  formId,
  isSubmitting,
  label,
  onSubmitAndContinue,
  continueLabel = "Crear y seguir creando",
  isChecking = false,
}: IFormSubmitButtonsProps) {
  return (
    <>
      {onSubmitAndContinue && (
        <Button
          type="button"
          variant="outline"
          disabled={isChecking}
          onClick={() => {
            /* Un segundo clic mientras guarda no hace nada. */
            if (!isSubmitting && !isChecking) {
              onSubmitAndContinue();
            }
          }}
        >
          {continueLabel}
        </Button>
      )}
      {/* Ancho mínimo: un «Crear» corto no queda como un botón angosto (Thony, 2026-11-09). */}
      <Button type="submit" form={formId} disabled={isChecking} aria-busy={isChecking} className="min-w-32">
        {(isSubmitting || isChecking) && <Loader2 className="animate-spin motion-reduce:animate-none" />}
        {label}
      </Button>
    </>
  );
}
