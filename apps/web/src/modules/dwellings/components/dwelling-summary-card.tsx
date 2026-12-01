import { type IDwellingDetailResource, dwellingStatusLabels, wallMaterialText } from "@juveco/shared/dwellings";
import {
  EFamilyRelationship,
  type IFamilyMemberResource,
  familyNameOf,
  familyRelationshipLabels,
} from "@juveco/shared/families";
import { populatedCenterOf } from "@juveco/shared/neighborhoods";
import { fullName } from "@juveco/shared/people";
import { type IPhone, formatInternationalPhone } from "@juveco/shared/phones";
import { genderLabels, userConditionLabels } from "@juveco/shared/user-profiles";
import type { Ref } from "react";

import { formatShortDate, todayIso } from "@/common/utils/format-date";
import {
  type ISummaryPerson,
  SummaryFamily,
  SummaryRow,
  SummarySectionTitle,
  ageLabel,
} from "@/modules/census/components/summary-parts";
import { headOf } from "@/modules/dwellings/utils/member-form";

const phoneText = (phone: IPhone): string => formatInternationalPhone(phone.countryPrefix, phone.number);

const toSummaryPerson = (member: IFamilyMemberResource): ISummaryPerson => ({
  key: member.id,
  name: fullName(member),
  isHead: member.relationship === EFamilyRelationship.HEAD,
  role: familyRelationshipLabels[member.relationship],
  gender: member.gender ? genderLabels[member.gender] : null,
  age: member.birthDate && member.age !== null ? ageLabel(member.age, formatShortDate(member.birthDate)) : null,
  documentNumber: member.documentNumber,
  phone: member.phone ? phoneText(member.phone) : null,
  conditions: member.conditions.map((condition) => userConditionLabels[condition]),
});

interface IDwellingSummaryCardProps {
  dwelling: IDwellingDetailResource;
  /** El nodo que se convierte en imagen. */
  ref?: Ref<HTMLDivElement>;
}

/**
 * La vivienda como el resumen de la encuesta, en una tarjeta que se convierte en imagen para
 * compartir con la familia (Thony, 2026-11-30). Sin fotos: vienen de Drive y no entran en la captura.
 */
export default function DwellingSummaryCard({ dwelling, ref }: IDwellingSummaryCardProps) {
  const populatedCenter = populatedCenterOf(dwelling.neighborhood.id);
  const memberCount = dwelling.families.reduce((total, family) => total + family.members.length, 0);
  const isGrouped = dwelling.families.length > 1;
  const contacts = dwelling.families.flatMap((family) =>
    family.contact ? [{ familyId: family.id, label: familyNameOf(headOf(family)), contact: family.contact }] : [],
  );

  return (
    <div ref={ref} className="space-y-4 bg-card p-5 text-sm text-foreground">
      <header className="border-b border-border pb-3">
        <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Padrón de viviendas</p>
        <p className="mt-0.5 font-heading text-lg font-semibold text-foreground">Vivienda {dwelling.code}</p>
        <p className="text-xs text-muted-foreground">Datos al {formatShortDate(todayIso())}</p>
      </header>

      <section>
        <SummarySectionTitle>Vivienda</SummarySectionTitle>
        <dl className="divide-y divide-border">
          <SummaryRow label="Centro poblado">{populatedCenter?.name ?? dwelling.neighborhood.name}</SummaryRow>
          {!dwelling.neighborhood.isWholeCenter && <SummaryRow label="Barrio">{dwelling.neighborhood.name}</SummaryRow>}
          <SummaryRow label="Estado">{dwellingStatusLabels[dwelling.status]}</SummaryRow>
          <SummaryRow label="Medidor">{dwelling.meterNumber ?? "Sin medidor"}</SummaryRow>
          <SummaryRow label="Paredes">{wallMaterialText(dwelling.wallMaterial, dwelling.wallMaterialOther) ?? "No indicado"}</SummaryRow>
          <SummaryRow label="Ubicación">
            {dwelling.latitude !== null && dwelling.longitude !== null ? "Marcada en el mapa" : "Sin marcar"}
          </SummaryRow>
          {dwelling.note && <SummaryRow label="Nota">{dwelling.note}</SummaryRow>}
        </dl>
      </section>

      <section>
        <SummarySectionTitle>{memberCount === 1 ? "1 persona" : `${memberCount} personas`}</SummarySectionTitle>
        {dwelling.families.map((family, position) => (
          <SummaryFamily
            key={family.id}
            label={isGrouped ? familyNameOf(headOf(family)) : null}
            isFirst={position === 0}
            people={family.members.map(toSummaryPerson)}
          />
        ))}
      </section>

      {(dwelling.submitter || contacts.length > 0) && (
        <section>
          <SummarySectionTitle>Contacto</SummarySectionTitle>
          <dl className="divide-y divide-border">
            {dwelling.submitter && (
              <SummaryRow label="Quien llenó">
                {[dwelling.submitter.name, dwelling.submitter.phone ? phoneText(dwelling.submitter.phone) : null]
                  .filter(Boolean)
                  .join("\n")}
              </SummaryRow>
            )}
            {contacts.map(({ familyId, label, contact }) => (
              <SummaryRow key={familyId} label={isGrouped ? `Para avisar (${label})` : "Para avisar al jefe(a)"}>
                {`${contact.name}\n${phoneText(contact.phone)}`}
              </SummaryRow>
            ))}
          </dl>
        </section>
      )}
    </div>
  );
}
