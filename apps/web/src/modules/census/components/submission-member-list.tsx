import { Badge } from "@juveco/ui/components/badge";
import { Button } from "@juveco/ui/components/button";
import { cn } from "@juveco/ui/lib/utils";
import {
  type ICensusMemberCandidate,
  type ICensusMemberInput,
  type ICensusMemberMatch,
  familyIndexOf,
} from "@juveco/shared/census-submissions";
import { familyRelationshipLabels } from "@juveco/shared/families";
import { fullName } from "@juveco/shared/people";
import { Pencil, UserMinus, UserPlus } from "lucide-react";

import { GroupBlock, SectionTitle } from "@/common/components/flat-section";
import RowActions, { type IRowAction } from "@/common/components/row-actions";
import { sortHeadThenAgeDesc } from "@/common/utils/sort-by-age";
import PersonCard from "@/modules/users/components/person-card";

export { SECTION_TITLE_CLASS } from "@/common/components/flat-section";

/** Lo que eligió el admin para un parecido: el id de la registrada, `null` (otra persona) o nada aún. */
export type TMemberDecision = string | null | undefined;

const CREATE_NEW = "NEW";

interface ICandidateChoiceProps {
  name: string;
  candidates: ICensusMemberCandidate[];
  decision: TMemberDecision;
  hasError: boolean;
  onDecide: (decision: string | null) => void;
}

/* Los datos de quien ya está registrada, en etiqueta–valor (no pegados con puntos). */
function CandidateData({ candidate }: { candidate: ICensusMemberCandidate }) {
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-2 text-muted-foreground">
      <dt>Celular:</dt>
      <dd>
        {candidate.phone ?? "Sin celular"}
        {candidate.isSamePhone && <span className="font-medium text-foreground"> (el mismo)</span>}
      </dd>
      <dt>DNI:</dt>
      <dd>{candidate.documentNumber ?? "Sin DNI"}</dd>
    </dl>
  );
}

/*
  «¿Es la misma persona?»: cada parecido (por nombre o por celular) y, al final, «Es otra persona».
  Nunca se une sola. Si es la misma, se actualiza con los datos de la solicitud.
*/
function CandidateChoice({ name, candidates, decision, hasError, onDecide }: ICandidateChoiceProps) {
  const options = [
    ...candidates.map((candidate) => ({
      value: candidate.userId,
      title: `Sí, es «${candidate.label}»`,
      candidate,
      blockedBy: candidate.dwellingCode,
    })),
    { value: CREATE_NEW, title: "No, es otra persona", candidate: null, blockedBy: null },
  ];
  const selected = decision === undefined ? undefined : (decision ?? CREATE_NEW);

  return (
    <fieldset className={cn("mt-3 border-l-2 pl-3", hasError ? "border-destructive" : "border-yellow")}>
      <legend className="text-sm font-semibold text-foreground">¿Ya estaba registrada?</legend>
      <p className="text-sm text-muted-foreground">Si es la misma, se actualiza con los datos de esta solicitud.</p>
      <div className="mt-1.5 space-y-1">
        {options.map((option) => {
          const isBlocked = option.blockedBy !== null;
          return (
            <label
              key={option.value}
              className={cn(
                "flex cursor-pointer items-start gap-2.5 py-1 text-sm",
                isBlocked && "cursor-not-allowed opacity-60",
              )}
            >
              <input
                type="radio"
                name={`candidate-${name}`}
                className="mt-0.5 size-4 accent-primary"
                checked={selected === option.value}
                disabled={isBlocked}
                onChange={() => onDecide(option.value === CREATE_NEW ? null : option.value)}
              />
              <span className="min-w-0">
                <span className="block font-medium text-foreground">{option.title}</span>
                {option.candidate && <CandidateData candidate={option.candidate} />}
                {isBlocked && <span className="block text-destructive">Ya integra la vivienda {option.blockedBy}.</span>}
              </span>
            </label>
          );
        })}
      </div>
      {hasError && <p className="mt-1 text-sm font-semibold text-destructive">Elige una opción antes de aprobar.</p>}
    </fieldset>
  );
}

interface IMemberItemProps {
  member: ICensusMemberInput;
  index: number;
  match: ICensusMemberMatch | null;
  candidates: ICensusMemberCandidate[];
  decision: TMemberDecision;
  hasTriedApprove: boolean;
  onDecide: (index: number, decision: string | null) => void;
  /** Sin acciones: la solicitud ya se revisó. */
  actions: IRowAction[] | null;
}

/* Una persona de la solicitud: la card común, con su badge de «ya existe» y la decisión de parecidos. */
function MemberItem({
  member,
  index,
  match,
  candidates,
  decision,
  hasTriedApprove,
  onDecide,
  actions,
}: IMemberItemProps) {
  const { person } = member;
  const details = person.details;
  return (
    <PersonCard
      name={fullName(person)}
      roleLabel={
        member.isHead ? "Jefe(a) de hogar" : member.relationship ? familyRelationshipLabels[member.relationship] : "Integrante"
      }
      isHead={member.isHead}
      gender={details?.gender ?? null}
      documentNumber={details?.documentNumber ?? null}
      birthDate={details?.birthDate ?? null}
      conditions={details?.conditions ?? []}
      conditionDetails={details ?? {}}
      personalDamage={details?.personalDamage ?? null}
      phone={person.phone ?? null}
      action={actions && <RowActions actions={actions} isBordered />}
      badges={
        /* Ya registrada por su DNI: se vincula y actualiza sola; si vive en otra vivienda, frena la aprobación. */
        match &&
        (match.dwellingCode ? (
          <Badge color="destructive">Ya está en {match.dwellingCode}</Badge>
        ) : (
          <Badge color="success">Ya registrada: se actualiza</Badge>
        ))
      }
    >
      {!match && candidates.length > 0 && (
        <CandidateChoice
          name={String(index)}
          candidates={candidates}
          decision={decision}
          hasError={hasTriedApprove && decision === undefined}
          onDecide={(next) => onDecide(index, next)}
        />
      )}
    </PersonCard>
  );
}

interface ISubmissionMemberListProps {
  members: ICensusMemberInput[];
  matches: (ICensusMemberMatch | null)[];
  candidates: ICensusMemberCandidate[][];
  decisions: TMemberDecision[];
  /** Ya intentó aprobar: se marcan las que faltan decidir. */
  hasTriedApprove: boolean;
  onDecide: (index: number, decision: string | null) => void;
  /**
   * Pendiente: corregir, quitar o agregar personas antes de aprobar (Thony, 2026-12-01: llegó una
   * persona que no vive ahí y faltaba otra). Sin esto, solo se mira.
   */
  editing?: {
    onEdit: (index: number) => void;
    onRemove: (index: number) => void;
    onAdd: (family: number) => void;
  };
}

/* «Familia Pérez Ruiz» con los apellidos del jefe(a); sin ellos, «Familia 2». */
export const familyLabelOf = (members: ICensusMemberInput[], position: number): string => {
  const head = members.find((member) => member.isHead) ?? members[0];
  const lastNames = head ? [head.person.paternalLastName, head.person.maternalLastName].filter(Boolean).join(" ") : "";
  return lastNames ? `Familia ${lastNames}` : `Familia ${position + 1}`;
};

/**
 * Las personas de la solicitud, una card por persona. Con dos o más familias, cada una empieza con
 * una línea divisoria y su nombre; con una sola, no se marca nada.
 */
export default function SubmissionMemberList({
  members,
  matches,
  candidates,
  decisions,
  hasTriedApprove,
  onDecide,
  editing,
}: ISubmissionMemberListProps) {
  /* La última persona no se quita: una solicitud tiene al menos una. */
  const canRemove = members.length > 1;
  const actionsOf = (index: number): IRowAction[] | null =>
    editing
      ? [
          { icon: Pencil, label: "Corregir persona", inline: true, onClick: () => editing.onEdit(index) },
          ...(canRemove
            ? [
                {
                  icon: UserMinus,
                  label: "Quitar de la solicitud",
                  variant: "destructive" as const,
                  onClick: () => editing.onRemove(index),
                },
              ]
            : []),
        ]
      : null;
  const familyIndexes = [...new Set(members.map(familyIndexOf))].sort((first, second) => first - second);
  const isGrouped = familyIndexes.length > 1;

  return (
    <section>
      <SectionTitle count={members.length}>Integrantes</SectionTitle>
      <div className="mt-2">
        {familyIndexes.map((familyIndex, position) => {
          /* Jefe(a) primero y el resto del mayor al menor; se guarda el índice original, que es el de las decisiones. */
          const indexes = sortHeadThenAgeDesc(
            members.flatMap((member, index) => (familyIndexOf(member) === familyIndex ? [index] : [])),
            (index) => members[index]?.isHead ?? false,
            (index) => members[index]?.person.details?.birthDate,
          );
          return (
            <GroupBlock
              key={familyIndex}
              isGrouped={isGrouped}
              label={familyLabelOf(
                indexes.map((index) => members[index]!),
                position,
              )}
            >
              <ul className="space-y-3">
                {indexes.map((index) => (
                  <MemberItem
                    key={index}
                    member={members[index]!}
                    index={index}
                    match={matches[index] ?? null}
                    candidates={candidates[index] ?? []}
                    decision={decisions[index]}
                    hasTriedApprove={hasTriedApprove}
                    onDecide={onDecide}
                    actions={actionsOf(index)}
                  />
                ))}
              </ul>
              {editing && (
                <Button variant="link" className="mt-2 h-auto px-0" onClick={() => editing.onAdd(familyIndex)}>
                  <UserPlus />
                  Agregar persona
                </Button>
              )}
            </GroupBlock>
          );
        })}
      </div>
    </section>
  );
}
