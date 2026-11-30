import { Label, OptionalBadge } from "@juveco/ui/components/label";
import type { ReactNode } from "react";

interface IFieldLabelProps {
  htmlFor: string;
  children: ReactNode;
  /** Pegado a la derecha del texto (p. ej. una `InfoTip`). Va fuera del label: tocarlo no enfoca el campo. */
  action?: ReactNode;
  /** El badge «Opcional», siempre al extremo derecho. */
  isOptional?: boolean;
}

/**
 * La etiqueta de un campo con su ayuda: «Material de las paredes (i) ········ Opcional»
 * (Thony, 2026-11-30). El (i) sigue al texto; el «Opcional», al extremo derecho.
 */
export default function FieldLabel({ htmlFor, children, action, isOptional = false }: IFieldLabelProps) {
  if (!action) {
    return (
      <Label htmlFor={htmlFor} isOptional={isOptional}>
        {children}
      </Label>
    );
  }
  return (
    /* Del alto de la etiqueta sola (14 px): el ícono y el badge no corren el campo hacia abajo. */
    <div className="flex h-3.5 items-center gap-1.5">
      <Label htmlFor={htmlFor}>{children}</Label>
      {action}
      {isOptional && <OptionalBadge className="ml-auto" />}
    </div>
  );
}
