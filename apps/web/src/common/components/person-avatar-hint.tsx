import { Popover, PopoverContent, PopoverTrigger } from "@juveco/ui/components/popover";
import { cn } from "@juveco/ui/lib/utils";
import type { ReactNode } from "react";

import InitialsAvatar, { avatarColorOf } from "@/common/components/initials-avatar";

interface IPersonAvatarHintProps {
  /** El nombre completo: sale en la burbuja y de él salen las iniciales y el color. */
  name: string;
  /** Lo que dice la burbuja si no es solo el nombre («Seguimiento: …», o varias líneas). */
  hint?: ReactNode;
  /** Lo que lee el lector de pantalla; por defecto la burbuja si es texto, si no el nombre. */
  label?: string;
  className?: string;
}

/**
 * Las iniciales de una persona en vez de su nombre escrito, como «Lo registró» en las tablas de
 * id-pos (Thony, 2026-12-09): menos texto en filas y cards. El nombre sale en una burbuja oscura
 * al pasar el mouse y también al tocarla en celular (un tooltip no se abre con el dedo).
 */
export default function PersonAvatarHint({
  name,
  hint = name,
  label = typeof hint === "string" ? hint : name,
  className,
}: IPersonAvatarHintProps) {
  return (
    <Popover>
      <PopoverTrigger
        openOnHover
        delay={150}
        aria-label={label}
        className={cn(
          "shrink-0 cursor-pointer rounded-full outline-none focus-visible:ring-4 focus-visible:ring-ring/30",
          className,
        )}
      >
        <InitialsAvatar name={name} color={avatarColorOf(name)} className="size-7 text-xs" />
      </PopoverTrigger>
      <PopoverContent side="top" align="center" sideOffset={6} className="rounded-sm bg-foreground px-3 py-1.5 text-xs font-medium text-background ring-0">
        {hint}
      </PopoverContent>
    </Popover>
  );
}
