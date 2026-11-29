import { cn } from "@juveco/ui/lib/utils";
import type {
  ICensusMemberCandidate,
  ICensusMemberInput,
  ICensusMemberMatch,
} from "@juveco/shared/census-submissions";
import { ageOn, todayInLima } from "@juveco/shared/dates";
import { familyRelationshipLabels } from "@juveco/shared/families";
import { fullName } from "@juveco/shared/people";
import { formatInternationalPhone } from "@juveco/shared/phones";
import { genderLabels, userConditionLabels } from "@juveco/shared/user-profiles";
import { CircleAlert, Link2 } from "lucide-react";

import { DetailSection } from "@/common/components/detail-section";
import { formatShortDate } from "@/common/utils/format-date";

/** Lo que eligió el admin para un parecido: el id de la registrada, `null` (otra persona) o nada aún. */
export type TMemberDecision = string | null | undefined;

const CREATE_NEW = "NEW";

const roleOf = (member: ICensusMemberInput): string =>
  member.isHead ? "Jefe(a) de hogar" : member.relationship ? familyRelationshipLabels[member.relationship] : "Integrante";

/* «DNI 12345678 · 34 años · Masculino · 987 654 321»: solo lo que llenaron. */
const factsOf = ({ person }: ICensusMemberInput): string => {
  const details = person.details;
  return [
    details?.documentNumber ? `DNI ${details.documentNumber}` : "Sin DNI",
    details?.birthDate
      ? `${ageOn(details.birthDate, todayInLima())} años (${formatShortDate(details.birthDate)})`
      : null,
    details?.gender ? genderLabels[details.gender] : null,
    person.phone ? formatInternationalPhone(person.phone.countryPrefix, person.phone.number) : null,
  ]
    .filter(Boolean)
    .join(" · ");
};

const conditionsOf = ({ person }: ICensusMemberInput): string | null => {
  const conditions = person.details?.conditions ?? [];
  return conditions.length > 0 ? conditions.map((condition) => userConditionLabels[condition]).join(", ") : null;
};

/* Ya registrada con su DNI: se vincula sola, salvo que ya viva en otra vivienda. */
function MatchNotice({ match }: { match: ICensusMemberMatch }) {
  if (match.dwellingCode) {
    return (
      <p className="mt-2 flex items-start gap-1.5 text-sm font-semibold text-destructive">
        <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
        Ya integra la vivienda {match.dwellingCode}: quítala de allá antes de aprobar.
      </p>
    );
  }
  return (
    <p className="mt-2 flex items-start gap-1.5 text-sm text-success">
      <Link2 aria-hidden className="mt-0.5 size-4 shrink-0" />
      Ya está registrada con ese DNI: se vincula sin crear otra.
    </p>
  );
}

interface ICandidateChoiceProps {
  name: string;
  candidates: ICensusMemberCandidate[];
  decision: TMemberDecision;
  hasError: boolean;
  onDecide: (decision: string | null) => void;
}

/* «¿Es la misma persona?»: cada parecido y, al final, «Es otra persona». Nunca se une sola. */
function CandidateChoice({ name, candidates, decision, hasError, onDecide }: ICandidateChoiceProps) {
  const options = [
    ...candidates.map((candidate) => ({
      value: candidate.userId,
      title: `Es la misma: completar a «${candidate.label}»`,
      hint: [candidate.phone, candidate.isSamePhone ? "mismo celular" : null, "sin DNI"].filter(Boolean).join(" · "),
      blockedBy: candidate.dwellingCode,
    })),
    { value: CREATE_NEW, title: "Es otra persona: crear nueva", hint: null, blockedBy: null },
  ];
  const selected = decision === undefined ? undefined : (decision ?? CREATE_NEW);

  return (
    <fieldset className="mt-2 rounded-lg border border-border bg-muted/50 p-3">
      <legend className="sr-only">¿Es la misma persona?</legend>
      <p className="text-sm font-semibold text-foreground">
        Puede que ya esté registrada con menos datos. ¿Es la misma persona?
      </p>
      <div className="mt-2 space-y-1.5">
        {options.map((option) => {
          const isBlocked = option.blockedBy !== null;
          return (
            <label
              key={option.value}
              className={cn(
                "flex cursor-pointer items-start gap-2.5 rounded-md border bg-card px-3 py-2 text-sm transition-colors",
                selected === option.value ? "border-primary" : "border-border hover:border-primary/40",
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
                {option.hint && <span className="block text-muted-foreground">{option.hint}</span>}
                {isBlocked && (
                  <span className="block text-destructive">Ya integra la vivienda {option.blockedBy}.</span>
                )}
              </span>
            </label>
          );
        })}
      </div>
      {hasError && <p className="mt-2 text-sm font-semibold text-destructive">Elige una opción antes de aprobar.</p>}
    </fieldset>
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
}

/**
 * Las personas de la solicitud como las escribieron. Debajo de cada una, si ya existe: por DNI se
 * vincula sola; por nombre parecido (sin DNI) el admin elige si es la misma o es otra.
 */
export default function SubmissionMemberList({
  members,
  matches,
  candidates,
  decisions,
  hasTriedApprove,
  onDecide,
}: ISubmissionMemberListProps) {
  return (
    <DetailSection title={members.length === 1 ? "1 persona" : `${members.length} personas`} isBordered isFlush>
      <ul className="divide-y divide-border">
        {members.map((member, index) => {
          const match = matches[index] ?? null;
          const options = candidates[index] ?? [];
          const conditions = conditionsOf(member);
          return (
            <li key={index} className="px-4 py-3">
              <p className="font-heading font-semibold text-foreground">{fullName(member.person)}</p>
              <p className="text-sm font-medium text-primary dark:text-blue-400">{roleOf(member)}</p>
              <p className="text-sm text-muted-foreground">{factsOf(member)}</p>
              {conditions && <p className="text-sm text-muted-foreground">Prioridad: {conditions}</p>}
              {match && <MatchNotice match={match} />}
              {!match && options.length > 0 && (
                <CandidateChoice
                  name={String(index)}
                  candidates={options}
                  decision={decisions[index]}
                  hasError={hasTriedApprove && decisions[index] === undefined}
                  onDecide={(decision) => onDecide(index, decision)}
                />
              )}
            </li>
          );
        })}
      </ul>
    </DetailSection>
  );
}
