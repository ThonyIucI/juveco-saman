import { Badge } from "@juveco/ui/components/badge";
import { cn } from "@juveco/ui/lib/utils";
import {
  type ICensusMemberCandidate,
  type ICensusMemberInput,
  type ICensusMemberMatch,
  familyIndexOf,
} from "@juveco/shared/census-submissions";
import { ageOn, todayInLima } from "@juveco/shared/dates";
import { familyRelationshipLabels } from "@juveco/shared/families";
import { fullName } from "@juveco/shared/people";
import { formatInternationalPhone } from "@juveco/shared/phones";
import { EGender, genderLabels, userConditionLabels } from "@juveco/shared/user-profiles";
import { Mars, Phone, Venus } from "lucide-react";

import WhatsAppButton from "@/common/components/whatsapp-button";
import { formatShortDate } from "@/common/utils/format-date";
import { GENDER_SELECTED_CLASS } from "@/modules/users/components/person-fields";

/** Lo que eligió el admin para un parecido: el id de la registrada, `null` (otra persona) o nada aún. */
export type TMemberDecision = string | null | undefined;

const CREATE_NEW = "NEW";

/* Título de sección, igual en toda la revisión: mayúsculas chicas y grises. */
export const SECTION_TITLE_CLASS = "font-heading text-sm font-semibold tracking-wide text-muted-foreground uppercase";

const ageText = (birthDate: string): string => {
  const age = ageOn(birthDate, todayInLima());
  return age === 0 ? "Menos de 1 año" : age === 1 ? "1 año" : `${age} años`;
};

/* «12 años · 09 may 2014»: primero la edad, luego la fecha de nacimiento. */
const ageAndBirthOf = ({ person }: ICensusMemberInput): string | null => {
  const birthDate = person.details?.birthDate;
  return birthDate ? `${ageText(birthDate)} · ${formatShortDate(birthDate)}` : null;
};

const GENDER_ICONS: Record<EGender, typeof Venus> = { [EGender.FEMALE]: Venus, [EGender.MALE]: Mars };

/* Al lado del nombre: rosado femenino, azul masculino, como en el formulario. */
function GenderChip({ gender }: { gender: EGender }) {
  const Icon = GENDER_ICONS[gender];
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold",
        GENDER_SELECTED_CLASS[gender],
      )}
    >
      <Icon aria-hidden className="size-3.5" />
      {genderLabels[gender]}
    </span>
  );
}

/* Un dato con su etiqueta en mayúsculas chicas; el valor baja de línea si no cabe, nunca se corta. */
function Fact({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="min-w-0">
      <p className="text-xs tracking-wide text-muted-foreground uppercase">{label}</p>
      <p className={cn("text-sm wrap-break-word", value ? "text-foreground" : "text-muted-foreground italic")}>
        {value ?? "No indicado"}
      </p>
    </div>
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
      title: `Sí, es «${candidate.label}»`,
      hint: [candidate.phone, candidate.isSamePhone ? "mismo celular" : null, "sin DNI"].filter(Boolean).join(" · "),
      blockedBy: candidate.dwellingCode,
    })),
    { value: CREATE_NEW, title: "No, es otra persona", hint: null, blockedBy: null },
  ];
  const selected = decision === undefined ? undefined : (decision ?? CREATE_NEW);

  return (
    <fieldset className={cn("mt-3 border-l-2 pl-3", hasError ? "border-destructive" : "border-yellow")}>
      <legend className="text-sm font-semibold text-foreground">¿Ya estaba registrada con menos datos?</legend>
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
                {option.hint && <span className="block text-muted-foreground">{option.hint}</span>}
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
}

/* Una persona: badges (cargo, condiciones, si ya existe), nombre, DNI y nacimiento, y su celular. */
function MemberItem({ member, index, match, candidates, decision, hasTriedApprove, onDecide }: IMemberItemProps) {
  const { person } = member;
  const phone = person.phone;
  const gender = person.details?.gender;
  return (
    <li className="rounded-lg border border-border p-4">
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge color={member.isHead ? "primary" : "neutral"}>
          {member.isHead ? "Jefe(a) de hogar" : member.relationship ? familyRelationshipLabels[member.relationship] : "Integrante"}
        </Badge>
        {(person.details?.conditions ?? []).map((condition) => (
          <Badge key={condition} color="orange">
            {userConditionLabels[condition]}
          </Badge>
        ))}
        {/* Ya registrada por su DNI: se vincula sola; si vive en otra vivienda, frena la aprobación. */}
        {match &&
          (match.dwellingCode ? (
            <Badge color="destructive">Ya está en {match.dwellingCode}</Badge>
          ) : (
            <Badge color="success">Ya registrada: se vincula</Badge>
          ))}
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1">
        <p className="font-heading text-base font-semibold text-foreground">{fullName(person)}</p>
        {gender && <GenderChip gender={gender} />}
      </div>

      <div className="mt-3 grid grid-cols-2 gap-3 border-t border-border pt-3">
        <Fact label="DNI" value={person.details?.documentNumber ?? null} />
        <Fact label="Edad" value={ageAndBirthOf(member)} />
      </div>

      {phone && (
        <div className="mt-3 flex items-center justify-between gap-2 rounded-lg bg-muted py-1.5 pr-1.5 pl-3 text-sm">
          <span className="flex items-center gap-2 text-foreground tabular-nums">
            <Phone aria-hidden className="size-4 text-muted-foreground" />
            {formatInternationalPhone(phone.countryPrefix, phone.number)}
          </span>
          <WhatsAppButton phone={phone} isBordered />
        </div>
      )}

      {!match && candidates.length > 0 && (
        <CandidateChoice
          name={String(index)}
          candidates={candidates}
          decision={decision}
          hasError={hasTriedApprove && decision === undefined}
          onDecide={(next) => onDecide(index, next)}
        />
      )}
    </li>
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

/* «Familia Pérez Ruiz» con los apellidos del jefe(a); sin ellos, «Familia 2». */
const familyLabelOf = (members: ICensusMemberInput[], position: number): string => {
  const head = members.find((member) => member.isHead) ?? members[0];
  const lastNames = head
    ? [head.person.paternalLastName, head.person.maternalLastName].filter(Boolean).join(" ")
    : "";
  return lastNames ? `Familia ${lastNames}` : `Familia ${position + 1}`;
};

/**
 * Las personas de la solicitud, sin cajas: una lista con líneas finas. Con dos o más familias, cada
 * una empieza con una línea más gruesa y su nombre. Quien ya existe por DNI lleva su badge; los
 * parecidos sin DNI se deciden ahí mismo.
 */
export default function SubmissionMemberList({
  members,
  matches,
  candidates,
  decisions,
  hasTriedApprove,
  onDecide,
}: ISubmissionMemberListProps) {
  const familyIndexes = [...new Set(members.map(familyIndexOf))].sort((first, second) => first - second);
  const isGrouped = familyIndexes.length > 1;

  return (
    <section>
      <h2 className={cn(SECTION_TITLE_CLASS, "flex items-center gap-2")}>
        Integrantes
        <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-muted px-1.5 text-xs text-foreground tabular-nums">
          {members.length}
        </span>
      </h2>

      {familyIndexes.map((familyIndex, position) => {
        const indexes = members.flatMap((member, index) => (familyIndexOf(member) === familyIndex ? [index] : []));
        return (
          <div key={familyIndex} className={cn(isGrouped && "mt-3 border-t-2 border-border pt-3")}>
            {isGrouped && (
              <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                {familyLabelOf(
                  indexes.map((index) => members[index]!),
                  position,
                )}
              </p>
            )}
            <ul className="mt-3 space-y-3">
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
                />
              ))}
            </ul>
          </div>
        );
      })}
    </section>
  );
}
