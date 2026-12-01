import { Badge } from "@juveco/ui/components/badge";
import { cn } from "@juveco/ui/lib/utils";
import { ageOn, todayInLima } from "@juveco/shared/dates";
import { type IPhone, formatInternationalPhone } from "@juveco/shared/phones";
import {
  EGender,
  type EPersonalDamage,
  type EUserCondition,
  type TConditionDetails,
  conditionLabelOf,
  genderLabels,
  personalDamageLabels,
} from "@juveco/shared/user-profiles";
import { Mars, Phone, Venus } from "lucide-react";
import type { ReactNode } from "react";

import WhatsAppButton from "@/common/components/whatsapp-button";
import { formatShortDate } from "@/common/utils/format-date";

import { GENDER_SELECTED_CLASS } from "./person-fields";

const GENDER_ICONS: Record<EGender, typeof Venus> = { [EGender.FEMALE]: Venus, [EGender.MALE]: Mars };

/** «12 años», «1 año», «Menos de 1 año». */
export const ageText = (birthDate: string): string => {
  const age = ageOn(birthDate, todayInLima());
  return age === 0 ? "Menos de 1 año" : age === 1 ? "1 año" : `${age} años`;
};

/* «12 años (09 may 2014)»: primero la edad, luego la fecha de nacimiento. */
const ageAndBirthOf = (birthDate: string | null): string | null =>
  birthDate ? `${ageText(birthDate)} (${formatShortDate(birthDate)})` : null;

/** Rosado femenino, azul masculino, como en el formulario. */
export function GenderChip({ gender }: { gender: EGender }) {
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

export interface IPersonCardProps {
  name: string;
  /** «Jefe(a) de hogar», «Hijo(a)»…: el primer badge. */
  roleLabel: string;
  isHead: boolean;
  gender: EGender | null;
  documentNumber: string | null;
  /** «AAAA-MM-DD». */
  birthDate: string | null;
  conditions: EUserCondition[];
  /** El dato de cada condición («Gestante (5 meses)»). */
  conditionDetails?: Partial<TConditionDetails>;
  /** Lesionado, desaparecido o fallecido (ficha, 2026-12-01). */
  personalDamage?: EPersonalDamage | null;
  phone: IPhone | null;
  /** De quién es el celular cuando no es suyo (el contacto del jefe sin celular). */
  phoneOwner?: string | null;
  /** Badges extra después de las condiciones (p. ej. «Ya registrada»). */
  badges?: ReactNode;
  /** Arriba a la derecha: editar, `⋯`. */
  action?: ReactNode;
  /** Al pie: lo que la pantalla necesite decidir sobre esta persona. */
  children?: ReactNode;
}

/**
 * Una persona en card: badges (parentesco, condiciones), nombre con su género al lado, DNI y edad, y
 * el celular en una franja gris con WhatsApp. La usan la revisión de solicitudes y el detalle de la
 * vivienda, para que se vean igual.
 */
export default function PersonCard({
  name,
  roleLabel,
  isHead,
  gender,
  documentNumber,
  birthDate,
  conditions,
  conditionDetails = {},
  personalDamage = null,
  phone,
  phoneOwner,
  badges,
  action,
  children,
}: IPersonCardProps) {
  return (
    <li className="rounded-lg border border-border p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <Badge color={isHead ? "primary" : "neutral"}>{roleLabel}</Badge>
          {personalDamage && <Badge color="destructive">{personalDamageLabels[personalDamage]}</Badge>}
          {conditions.map((condition) => (
            <Badge key={condition} color="orange">
              {conditionLabelOf(condition, conditionDetails)}
            </Badge>
          ))}
          {badges}
        </div>
        {action}
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1">
        <p className="font-heading text-base font-semibold text-foreground">{name}</p>
        {gender && <GenderChip gender={gender} />}
      </div>

      <div className="mt-3 grid grid-cols-2 gap-3 border-t border-border pt-3">
        <Fact label="DNI" value={documentNumber} />
        <Fact label="Edad" value={ageAndBirthOf(birthDate)} />
      </div>

      {phone && (
        <div className="mt-3 flex items-center justify-between gap-2 rounded-lg bg-muted py-1.5 pr-1.5 pl-3 text-sm">
          <span className="flex min-w-0 items-center gap-2 text-foreground tabular-nums">
            <Phone aria-hidden className="size-4 shrink-0 text-muted-foreground" />
            <span className="min-w-0 wrap-break-word">
              {formatInternationalPhone(phone.countryPrefix, phone.number)}
              {phoneOwner && <span className="block text-xs text-muted-foreground">De {phoneOwner}</span>}
            </span>
          </span>
          <WhatsAppButton phone={phone} isBordered />
        </div>
      )}

      {children}
    </li>
  );
}
