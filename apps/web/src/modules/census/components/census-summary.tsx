import { Badge } from "@juveco/ui/components/badge";
import { ageOn, todayInLima } from "@juveco/shared/dates";
import { EWallMaterial, dwellingStatusLabels, wallMaterialLabels } from "@juveco/shared/dwellings";
import { type EFamilyRelationship, familyRelationshipLabels } from "@juveco/shared/families";
import { neighborhoodOf, populatedCenterOf } from "@juveco/shared/neighborhoods";
import { fullName } from "@juveco/shared/people";
import { formatInternationalPhone } from "@juveco/shared/phones";
import { type EGender, type EUserCondition, genderLabels, userConditionLabels } from "@juveco/shared/user-profiles";
import { Star } from "lucide-react";
import type { ReactNode } from "react";

import { formatShortDate } from "@/common/utils/format-date";
import { writtenDateToIso } from "@/common/utils/person-form";

import { type ICensusDraft, type IPersonDraft, familiesOf, familyLabelOf } from "@/modules/census/utils/census-draft";

export const personNameOf = ({ values }: IPersonDraft): string =>
  fullName({
    firstName: values.firstName,
    paternalLastName: values.paternalLastName || null,
    maternalLastName: values.maternalLastName || null,
  });

export const personRoleOf = ({ values }: IPersonDraft): string =>
  values.isHead ? "Jefe(a) de hogar" : familyRelationshipLabels[values.relationship as EFamilyRelationship];

/* «12 años (09 may 2014)», «Menos de 1 año (…)»; sin fecha válida, nada. */
const ageLabelOf = ({ values }: IPersonDraft): string | null => {
  const iso = writtenDateToIso(values.birthDate);
  if (!iso) {
    return null;
  }
  const age = ageOn(iso, todayInLima());
  const years = age === 0 ? "Menos de 1 año" : age === 1 ? "1 año" : `${age} años`;
  return `${years} (${formatShortDate(iso)})`;
};

const MISSING = <span className="font-normal text-muted-foreground">No indicado</span>;

/* Una persona: su nombre y, debajo, cada dato con su etiqueta (nada de datos pegados con puntos). */
function PersonSummary({ person }: { person: IPersonDraft }) {
  const { values } = person;
  const phoneNumber = values.phone.number.trim();
  const age = ageLabelOf(person);
  return (
    <li className="py-3">
      <p className="flex items-center gap-1.5 font-semibold text-foreground">
        {personNameOf(person)}
        {values.isHead && <Star aria-label="Jefe(a) de hogar" className="size-4 shrink-0 fill-primary text-primary" />}
      </p>
      <dl className="mt-1.5 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
        <PersonField label="Parentesco">{personRoleOf(person)}</PersonField>
        <PersonField label="Género">{values.gender ? genderLabels[values.gender as EGender] : MISSING}</PersonField>
        <PersonField label="Edad">{age ?? MISSING}</PersonField>
        <PersonField label="DNI">{values.documentNumber || <span className="font-normal text-muted-foreground">Sin DNI</span>}</PersonField>
        {phoneNumber && (
          <PersonField label="Celular">{formatInternationalPhone(values.phone.countryPrefix, phoneNumber)}</PersonField>
        )}
        {values.conditions.length > 0 && (
          <PersonField label="Condiciones">
            <span className="flex flex-wrap justify-end gap-1">
              {values.conditions.map((condition) => (
                <Badge key={condition} color="orange">
                  {userConditionLabels[condition as EUserCondition]}
                </Badge>
              ))}
            </span>
          </PersonField>
        )}
      </dl>
    </li>
  );
}

const PersonField = ({ label, children }: { label: string; children: ReactNode }) => (
  <>
    <dt className="text-muted-foreground">{label}</dt>
    <dd className="text-right font-medium text-foreground">{children}</dd>
  </>
);

const Row = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="flex justify-between gap-4 py-2">
    <dt className="shrink-0 text-muted-foreground">{label}</dt>
    {/* Nombre y celular en dos líneas, no pegados con un punto. */}
    <dd className="text-right font-medium whitespace-pre-line text-foreground">{children}</dd>
  </div>
);

interface ICensusSummaryProps {
  draft: ICensusDraft;
  /** Las miniaturas de las fotos elegidas (URL locales). */
  photoUrls: string[];
  /** Quien envía, ya armado: nombre y celular en dos líneas; `null` con sesión. */
  submitterLabel: string | null;
}

/** El resumen antes de enviar: lo justo para revisar de un vistazo. */
export default function CensusSummary({ draft, photoUrls, submitterLabel }: ICensusSummaryProps) {
  const { dwelling, people } = draft;
  const neighborhood = neighborhoodOf(dwelling.neighborhoodId);
  const populatedCenter = populatedCenterOf(dwelling.neighborhoodId);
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
          <Row label="Centro poblado">{populatedCenter?.name ?? "—"}</Row>
          {neighborhood && !neighborhood.isWholeCenter && <Row label="Barrio">{neighborhood.name}</Row>}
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
        {familiesOf(people).map(({ family, people: familyPeople }, position, families) => (
          <div key={family} className={position > 0 ? "mt-2 border-t-2 border-border pt-2" : undefined}>
            {families.length > 1 && (
              <p className="pt-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                {familyLabelOf(familyPeople, position)}
              </p>
            )}
            <ul className="divide-y divide-border">
              {familyPeople.map((person) => (
                <PersonSummary key={person.key} person={person} />
              ))}
            </ul>
          </div>
        ))}
      </section>

      <section>
        <h3 className="font-heading text-base font-semibold text-foreground">
          {photoUrls.length === 0 ? "Sin fotos" : photoUrls.length === 1 ? "1 foto" : `${photoUrls.length} fotos`}
        </h3>
        {photoUrls.length > 0 && (
          <ul className="mt-2 grid grid-cols-5 gap-1.5">
            {photoUrls.map((url) => (
              <li key={url} className="aspect-square overflow-hidden rounded-md border border-border bg-muted">
                <img src={url} alt="" className="size-full object-cover" />
              </li>
            ))}
          </ul>
        )}
      </section>

      {(submitterLabel || contactNumber) && (
        <section>
          <h3 className="font-heading text-base font-semibold text-foreground">Contacto</h3>
          <dl className="divide-y divide-border">
            {submitterLabel && <Row label="Quien llena">{submitterLabel}</Row>}
            {contactNumber && (
              <Row label="Para avisar al jefe(a)">
                {`${draft.contactName.trim()}\n${formatInternationalPhone(draft.contactPhone.countryPrefix, contactNumber)}`}
              </Row>
            )}
          </dl>
        </section>
      )}
    </div>
  );
}
