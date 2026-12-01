import { Button } from "@juveco/ui/components/button";
import { IconButton } from "@juveco/ui/components/icon-button";
import {
  type IFamilyMemberResource,
  type IFamilyResource,
  familyNameOf,
  familyRelationshipLabels,
  livelihoodLabels,
} from "@juveco/shared/families";
import { fullName } from "@juveco/shared/people";
import { CirclePlus, LayoutGrid, Pencil, Rows3, Trash2, UserMinus, UsersRound } from "lucide-react";

import { CountBadge, GroupBlock, SectionTitle } from "@/common/components/flat-section";
import RowActions, { type IRowAction } from "@/common/components/row-actions";
import { FADE_IN_CLASS } from "@/common/constants/motion";
import { useStoredBoolean } from "@/common/hooks/use-stored-boolean";
import { sortHeadThenAgeDesc } from "@/common/utils/sort-by-age";
import MemberCompactTable from "@/modules/dwellings/components/member-compact-table";
import { isHeadMember } from "@/modules/dwellings/utils/member-display";
import { headOf } from "@/modules/dwellings/utils/member-form";
import PersonCard from "@/modules/users/components/person-card";

/* Cards o vista compacta: se recuerda en este navegador. Por defecto, la compacta. */
const COMPACT_VIEW_KEY = "juveco:dwelling-members-compact";

interface IMemberListProps {
  families: IFamilyResource[];
  onEditMember: (member: IFamilyMemberResource) => void;
  onRemoveMember: (member: IFamilyMemberResource) => void;
  onDeleteFamily: (family: IFamilyResource) => void;
  /** «Agregar integrante» de esa familia. */
  onAddMember: (family: IFamilyResource) => void;
  /** «Agregar familia»: entra su jefe(a). */
  onAddFamily: () => void;
}

/* Fila de agregar al pie de cada familia, a todo el ancho de la grilla. */
function AddMemberRow({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-primary/30 bg-primary/5 text-sm font-medium text-primary transition-colors outline-none hover:bg-primary/10 focus-visible:bg-primary/10 dark:text-blue-400"
    >
      <CirclePlus aria-hidden className="size-5 text-primary" />
      Agregar integrante
    </button>
  );
}

/* La card común de persona, con editar directo y «Quitar» en `⋯`. El jefe sin celular muestra el de su contacto. */
function MemberCard({
  family,
  member,
  onEdit,
  onRemove,
}: {
  family: IFamilyResource;
  member: IFamilyMemberResource;
  onEdit: () => void;
  onRemove: () => void;
}) {
  const isHead = isHeadMember(member);
  const contact = isHead && !member.phone ? family.contact : null;
  const actions: IRowAction[] = [
    { icon: Pencil, label: "Editar integrante", inline: true, onClick: onEdit },
    { icon: UserMinus, label: "Quitar de la vivienda", variant: "destructive", onClick: onRemove },
  ];
  return (
    <PersonCard
      name={fullName(member)}
      roleLabel={familyRelationshipLabels[member.relationship]}
      isHead={isHead}
      gender={member.gender}
      documentNumber={member.documentNumber}
      birthDate={member.birthDate}
      conditions={member.conditions}
      conditionDetails={member}
      personalDamage={member.personalDamage}
      phone={member.phone ?? contact?.phone ?? null}
      phoneOwner={contact?.name}
      action={<RowActions actions={actions} isBordered />}
    />
  );
}

/**
 * Los integrantes de la vivienda, sin caja: una card por persona (1 columna en celular, 2 o 3 en
 * escritorio). Cada familia tiene su «Agregar integrante»; «Agregar familia» va junto al título.
 * Con dos o más familias, cada una empieza con una línea y su nombre (y `⋯` para eliminarla).
 */
export default function MemberList({
  families,
  onEditMember,
  onRemoveMember,
  onDeleteFamily,
  onAddMember,
  onAddFamily,
}: IMemberListProps) {
  const total = families.reduce((sum, family) => sum + family.members.length, 0);
  const isGrouped = families.length > 1;
  const { value: isCompact, toggle: toggleCompact } = useStoredBoolean(COMPACT_VIEW_KEY, true);
  /* En las dos vistas: el jefe(a) primero y el resto del mayor al menor. */
  const sortedFamilies = families.map((family) => ({
    ...family,
    members: sortHeadThenAgeDesc(family.members, isHeadMember, (member) => member.birthDate),
  }));

  return (
    <section>
      <SectionTitle
        count={total}
        action={
          families.length > 0 && (
            <div className="flex items-center gap-2">
              <Button type="button" variant="outline" size="sm" onClick={onAddFamily}>
                <UsersRound />
                Agregar familia
              </Button>
              <IconButton
                size="md"
                isBordered
                label={isCompact ? "Ver en cards" : "Ver en vista compacta"}
                onClick={toggleCompact}
              >
                {isCompact ? <LayoutGrid /> : <Rows3 />}
              </IconButton>
            </div>
          )
        }
      >
        Integrantes
      </SectionTitle>

      {families.length === 0 ? (
        /* Vivienda sin nadie: lo primero es una familia con su jefe(a). */
        <div className="mt-3 flex flex-col items-center gap-3 rounded-lg border border-dashed border-border py-10 text-center">
          <p className="text-sm text-muted-foreground">Todavía no hay nadie en esta vivienda.</p>
          <Button type="button" onClick={onAddFamily}>
            <UsersRound />
            Agregar familia
          </Button>
        </div>
      ) : (
        <div className={`mt-2 ${FADE_IN_CLASS}`}>
          {sortedFamilies.map((family) => (
            <GroupBlock
              key={family.id}
              isGrouped={isGrouped}
              label={
                <>
                  {familyNameOf(headOf(family))}
                  <CountBadge count={family.members.length} />
                </>
              }
              action={
                <RowActions
                  actions={[{ icon: Trash2, label: "Eliminar familia", variant: "destructive", onClick: () => onDeleteFamily(family) }]}
                  isBordered
                />
              }
            >
              <FamilyLivelihood family={family} />
              {isCompact ? (
                <MemberCompactTable family={family} onEditMember={onEditMember} onRemoveMember={onRemoveMember} />
              ) : (
                <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                  {family.members.map((member) => (
                    <MemberCard
                      key={member.id}
                      family={family}
                      member={member}
                      onEdit={() => onEditMember(member)}
                      onRemove={() => onRemoveMember(member)}
                    />
                  ))}
                </ul>
              )}
              <div className="mt-3">
                <AddMemberRow onClick={() => onAddMember(family)} />
              </div>
            </GroupBlock>
          ))}
        </div>
      )}
    </section>
  );
}

/* Los medios de vida de la familia, en una fila etiqueta–valor; sin datos, no se muestra. */
function FamilyLivelihood({ family }: { family: IFamilyResource }) {
  if (family.livelihoods.length === 0 && !family.activityType) {
    return null;
  }
  return (
    <dl className="mb-3 flex flex-wrap gap-x-6 gap-y-1 text-sm">
      {family.livelihoods.length > 0 && (
        <div className="flex gap-1.5">
          <dt className="text-muted-foreground">Medios de vida</dt>
          <dd className="font-medium text-foreground">
            {family.livelihoods.map((livelihood) => livelihoodLabels[livelihood]).join(", ")}
          </dd>
        </div>
      )}
      {family.activityType && (
        <div className="flex gap-1.5">
          <dt className="text-muted-foreground">Actividad</dt>
          <dd className="font-medium text-foreground">{family.activityType}</dd>
        </div>
      )}
    </dl>
  );
}
