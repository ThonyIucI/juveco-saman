import { EWallMaterial, dwellingStatusLabels, wallMaterialLabels } from "@juveco/shared/dwellings";
import { type EFamilyRelationship, familyRelationshipLabels } from "@juveco/shared/families";
import { NEIGHBORHOODS } from "@juveco/shared/neighborhoods";
import { fullName } from "@juveco/shared/people";
import { formatInternationalPhone } from "@juveco/shared/phones";
import type { ReactNode } from "react";

import type { ICensusDraft, IPersonDraft } from "@/modules/census/utils/census-draft";

export const personNameOf = ({ values }: IPersonDraft): string =>
  fullName({
    firstName: values.firstName,
    paternalLastName: values.paternalLastName || null,
    maternalLastName: values.maternalLastName || null,
  });

export const personRoleOf = ({ values }: IPersonDraft): string =>
  values.isHead ? "Jefe(a) de hogar" : familyRelationshipLabels[values.relationship as EFamilyRelationship];

const Row = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="flex justify-between gap-4 py-2">
    <dt className="shrink-0 text-muted-foreground">{label}</dt>
    <dd className="text-right font-medium text-foreground">{children}</dd>
  </div>
);

interface ICensusSummaryProps {
  draft: ICensusDraft;
  /** Quien envía, ya armado («Rosa Díaz · 987 654 321»); `null` con sesión. */
  submitterLabel: string | null;
}

/** El resumen antes de enviar: lo justo para revisar de un vistazo. */
export default function CensusSummary({ draft, submitterLabel }: ICensusSummaryProps) {
  const { dwelling, people } = draft;
  const neighborhood = NEIGHBORHOODS.find((item) => item.id === dwelling.neighborhoodId)?.name ?? "—";
  const material =
    dwelling.wallMaterial === EWallMaterial.OTHER
      ? dwelling.wallMaterialOther
      : dwelling.wallMaterial
        ? wallMaterialLabels[dwelling.wallMaterial]
        : "No indicado";
  const contactNumber = draft.contactPhone.number.trim();

  return (
    <div className="space-y-4 text-sm">
      <section>
        <h3 className="font-heading text-base font-semibold text-foreground">Vivienda</h3>
        <dl className="divide-y divide-border">
          <Row label="Barrio">{neighborhood}</Row>
          <Row label="Estado">{dwellingStatusLabels[dwelling.status]}</Row>
          <Row label="Medidor">{dwelling.meterNumber.trim() || "Sin medidor"}</Row>
          <Row label="Paredes">{material}</Row>
          <Row label="Ubicación">{dwelling.position ? "Marcada en el mapa" : "Sin marcar"}</Row>
          {dwelling.note.trim() && <Row label="Nota">{dwelling.note.trim()}</Row>}
        </dl>
      </section>

      <section>
        <h3 className="font-heading text-base font-semibold text-foreground">
          {people.length === 1 ? "1 persona" : `${people.length} personas`}
        </h3>
        <ul className="divide-y divide-border">
          {people.map((person) => (
            <li key={person.key} className="py-2">
              <p className="font-medium text-foreground">{personNameOf(person)}</p>
              <p className="text-muted-foreground">
                {personRoleOf(person)} · {person.values.documentNumber ? `DNI ${person.values.documentNumber}` : "Sin DNI"}
              </p>
            </li>
          ))}
        </ul>
      </section>

      {(submitterLabel || contactNumber) && (
        <section>
          <h3 className="font-heading text-base font-semibold text-foreground">Contacto</h3>
          <dl className="divide-y divide-border">
            {submitterLabel && <Row label="Quien llena">{submitterLabel}</Row>}
            {contactNumber && (
              <Row label="Para avisar al jefe(a)">
                {draft.contactName.trim()} · {formatInternationalPhone(draft.contactPhone.countryPrefix, contactNumber)}
              </Row>
            )}
          </dl>
        </section>
      )}
    </div>
  );
}
