"use client";

import { Badge } from "@juveco/ui/components/badge";
import { cn } from "@juveco/ui/lib/utils";
import * as React from "react";

/**
 * El badge gris «Opcional» al lado de la etiqueta de un campo (como `isOptional` del saas), en
 * vez de «(opcional)» dentro del texto (Thony, 2026-11-29).
 */
function OptionalBadge({ className }: { className?: string }) {
  return (
    <Badge className={cn("font-medium", className)}>
      Opcional
    </Badge>
  );
}

interface ILabelProps extends React.ComponentProps<"label"> {
  /** Un campo que se puede dejar vacío: el badge «Opcional» a la derecha. */
  isOptional?: boolean;
}

function Label({ className, isOptional = false, children, ...props }: ILabelProps) {
  return (
    <label
      data-slot="label"
      className={cn(
        "flex items-center gap-2 font-sans text-sm font-normal text-label leading-none select-none group-data-[disabled=true]:pointer-events-none group-data-[disabled=true]:opacity-50 peer-disabled:cursor-not-allowed peer-disabled:opacity-50",
        className,
      )}
      {...props}
    >
      {children}
      {/* Sin alto propio: el badge (20 px) no estira la etiqueta (14 px) ni corre el campo hacia abajo. */}
      {isOptional && <OptionalBadge className="-my-1 ml-auto" />}
    </label>
  );
}

export { Label, OptionalBadge };
