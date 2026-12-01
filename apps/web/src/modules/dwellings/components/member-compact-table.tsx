import { Badge } from "@juveco/ui/components/badge";
import { IconButton } from "@juveco/ui/components/icon-button";
import { cn } from "@juveco/ui/lib/utils";
import { type IFamilyMemberResource, type IFamilyResource, familyRelationshipLabels } from "@juveco/shared/families";
import { formatInternationalPhone } from "@juveco/shared/phones";
import { conditionLabelOf, genderLabels, personalDamageLabels } from "@juveco/shared/user-profiles";
import { ChevronLeft, ChevronRight, Pencil, Star, UserMinus } from "lucide-react";
import { useRef } from "react";

import { SCROLL_ARROW_CLASS } from "@/common/components/horizontal-scroller";
import RowActions, { type IRowAction } from "@/common/components/row-actions";
import { useScrollEdges } from "@/common/hooks/use-scroll-edges";
import { formatShortDate } from "@/common/utils/format-date";
import { isHeadMember } from "@/modules/dwellings/utils/member-display";

const EMPTY_CELL = "—";

/* Las columnas fijas no dejan ver lo que pasa por debajo: llevan el fondo de la página. */
const STICKY_BG = "bg-background md:bg-card";

/*
  Anchos fijos: cada familia es su propia tabla y así las columnas quedan alineadas entre familias.
  El número y ⋯ se quedan quietos; el resto (nombres incluidos) se desliza a los lados.
*/
const COLUMNS = [
  { label: "Nombres", width: "w-36" },
  { label: "Apellidos", width: "w-44" },
  { label: "Parentesco", width: "w-40" },
  { label: "DNI", width: "w-28" },
  { label: "Edad", width: "w-40" },
  { label: "Género", width: "w-28" },
  { label: "Condiciones", width: "w-64" },
  { label: "Celular", width: "w-48" },
] as const;

const ageCell = (member: IFamilyMemberResource): string => {
  if (member.age === null || !member.birthDate) {
    return EMPTY_CELL;
  }
  const age = member.age === 0 ? "Menos de 1 año" : member.age === 1 ? "1 año" : `${member.age} años`;
  return `${age} (${formatShortDate(member.birthDate)})`;
};

/* El celular de la fila; el jefe sin celular muestra el de su contacto, con su nombre. */
const phoneCell = (family: IFamilyResource, member: IFamilyMemberResource): string => {
  const phone = member.phone ?? (isHeadMember(member) ? family.contact?.phone : null);
  if (!phone) {
    return EMPTY_CELL;
  }
  const number = formatInternationalPhone(phone.countryPrefix, phone.number);
  return member.phone ? number : `${number} (de ${family.contact?.name})`;
};

interface IMemberCompactTableProps {
  family: IFamilyResource;
  onEditMember: (member: IFamilyMemberResource) => void;
  onRemoveMember: (member: IFamilyMemberResource) => void;
}

/**
 * Vista compacta de una familia: una fila por persona. El número queda fijo a la izquierda y el
 * `⋯` a la derecha; nombres, apellidos, DNI, edad y demás se ven deslizando a los lados.
 */
export default function MemberCompactTable({ family, onEditMember, onRemoveMember }: IMemberCompactTableProps) {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const { edges, measure, scrollBy } = useScrollEdges(scrollerRef, family.members);
  const actionsOf = (member: IFamilyMemberResource): IRowAction[] => [
    { icon: Pencil, label: "Editar integrante", onClick: () => onEditMember(member) },
    { icon: UserMinus, label: "Quitar de la vivienda", variant: "destructive", onClick: () => onRemoveMember(member) },
  ];

  return (
    <div className="relative">
      {/* Flechas flotantes de escritorio, junto a las columnas fijas (# a la izquierda, ⋯ a la derecha). */}
      {edges.canLeft && (
        <IconButton
          label="Ver columnas anteriores"
          size="xs"
          className={cn(SCROLL_ARROW_CLASS, "absolute top-1/2 left-13 z-20 -translate-y-1/2")}
          onClick={() => scrollBy(-1)}
        >
          <ChevronLeft />
        </IconButton>
      )}
      {edges.canRight && (
        <IconButton
          label="Ver más columnas"
          size="xs"
          className={cn(SCROLL_ARROW_CLASS, "absolute top-1/2 right-16 z-20 -translate-y-1/2")}
          onClick={() => scrollBy(1)}
        >
          <ChevronRight />
        </IconButton>
      )}
      {/* Sin barra visible, como `HorizontalScroller`: en celular se desliza con el dedo. */}
      <div ref={scrollerRef} onScroll={measure} className="overflow-x-auto rounded-lg border border-border scrollbar-none">
      <table className="w-max table-fixed text-sm">
        <colgroup>
          <col className="w-11" />
          {COLUMNS.map((column) => (
            <col key={column.label} className={column.width} />
          ))}
          <col className="w-14" />
        </colgroup>
        <thead>
          <tr className="border-b border-border bg-muted text-left text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            <th className="sticky left-0 z-10 border-r border-border bg-muted px-2 py-2.5 text-center">#</th>
            {COLUMNS.map((column) => (
              <th key={column.label} className="px-3 py-2.5 whitespace-nowrap">
                {column.label}
              </th>
            ))}
            <th aria-label="Acciones" className="sticky right-0 z-10 border-l border-border bg-muted" />
          </tr>
        </thead>
        {/* Filas en 12 px: entra más en cada fila sin deslizar tanto. */}
        <tbody className="text-xs">
          {family.members.map((member, index) => (
            <tr key={member.id} className="border-b border-border last:border-0">
              <td
                className={cn(
                  "sticky left-0 z-10 border-r border-border px-2 py-2 text-center text-muted-foreground tabular-nums",
                  STICKY_BG,
                )}
              >
                {index + 1}
              </td>
              <td className="px-3 py-2">
                <span className="flex items-center gap-1.5">
                  <span className="truncate font-semibold text-foreground">{member.firstName}</span>
                  {isHeadMember(member) && (
                    <Star aria-label="Jefe(a) de hogar" className="size-3.5 shrink-0 fill-primary text-primary" />
                  )}
                </span>
              </td>
              <td className="truncate px-3 py-2 text-foreground">
                {[member.paternalLastName, member.maternalLastName].filter(Boolean).join(" ") || EMPTY_CELL}
              </td>
              <td className="truncate px-3 py-2">{familyRelationshipLabels[member.relationship]}</td>
              <td className="px-3 py-2 tabular-nums">{member.documentNumber ?? EMPTY_CELL}</td>
              <td className="truncate px-3 py-2">{ageCell(member)}</td>
              <td className="px-3 py-2">{member.gender ? genderLabels[member.gender] : EMPTY_CELL}</td>
              <td className="px-3 py-2">
                {member.conditions.length > 0 || member.personalDamage ? (
                  <span className="flex flex-wrap gap-1">
                    {member.personalDamage && <Badge color="yellow">{personalDamageLabels[member.personalDamage]}</Badge>}
                    {member.conditions.map((condition) => (
                      <Badge key={condition} color="orange">
                        {conditionLabelOf(condition, member)}
                      </Badge>
                    ))}
                  </span>
                ) : (
                  EMPTY_CELL
                )}
              </td>
              <td className="truncate px-3 py-2 tabular-nums">{phoneCell(family, member)}</td>
              <td className={cn("sticky right-0 z-10 border-l border-border px-2 py-1.5", STICKY_BG)}>
                <div className="flex justify-center">
                  <RowActions actions={actionsOf(member)} isBordered />
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </div>
  );
}
