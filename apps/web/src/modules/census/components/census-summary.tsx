import { ageOn, todayInLima } from "@juveco/shared/dates";
import {
  dwellingStatusLabels,
  electricityText,
  floorMaterialText,
  ownershipText,
  roofMaterialText,
  wallMaterialText,
  waterSourceText,
} from "@juveco/shared/dwellings";
import { type EFamilyRelationship, familyRelationshipLabels } from "@juveco/shared/families";
import { neighborhoodOf, populatedCenterOf } from "@juveco/shared/neighborhoods";
import { fullName } from "@juveco/shared/people";
import { formatInternationalPhone } from "@juveco/shared/phones";
import {
  type EGender,
  type EUserCondition,
  conditionLabelOf,
  genderLabels,
  isPersonalDamage,
  personalDamageLabels,
} from "@juveco/shared/user-profiles";

import { formatShortDate } from "@/common/utils/format-date";
import { toDetailsPayload, writtenDateToIso } from "@/common/utils/person-form";
import { isOwnedOf } from "@/modules/dwellings/utils/dwelling-options";

import {
  type ISummaryPerson,
  SummaryFamily,
  SummaryRow,
  SummarySectionTitle,
  ageLabel,
} from "@/modules/census/components/summary-parts";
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
  return iso ? ageLabel(ageOn(iso, todayInLima()), formatShortDate(iso)) : null;
};

/* Lo que escribió en la encuesta, en el formato común del resumen. */
const toSummaryPerson = (person: IPersonDraft): ISummaryPerson => {
  const { values } = person;
  const phoneNumber = values.phone.number.trim();
  return {
    key: person.key,
    name: personNameOf(person),
    isHead: values.isHead,
    role: personRoleOf(person),
    gender: values.gender ? genderLabels[values.gender as EGender] : null,
    age: ageLabelOf(person),
    documentNumber: values.documentNumber || null,
    phone: phoneNumber ? formatInternationalPhone(values.phone.countryPrefix, phoneNumber) : null,
    conditions: [
      ...(isPersonalDamage(values.personalDamage) ? [personalDamageLabels[values.personalDamage]] : []),
      ...values.conditions.map((condition) => {
        const details = toDetailsPayload(values);
        return conditionLabelOf(condition as EUserCondition, details);
      }),
    ],
  };
};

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
  const NOT_GIVEN = "No indicado";
  const walls = wallMaterialText(dwelling.wallMaterial || null, dwelling.wallMaterialOther) ?? NOT_GIVEN;
  const roof = roofMaterialText(dwelling.roofMaterial || null, dwelling.roofMaterialOther) ?? NOT_GIVEN;
  const floor = floorMaterialText(dwelling.floorMaterial || null, dwelling.floorMaterialOther) ?? NOT_GIVEN;
  const water = waterSourceText(dwelling.waterSource || null, dwelling.waterSourceOther) ?? NOT_GIVEN;
  const contactNumber = draft.contactPhone.number.trim();

  return (
    <div className="space-y-4 text-sm">
      <section>
        <SummarySectionTitle>Vivienda</SummarySectionTitle>
        <dl className="divide-y divide-border">
          <SummaryRow label="Centro poblado">{populatedCenter?.name ?? "—"}</SummaryRow>
          {neighborhood && !neighborhood.isWholeCenter && <SummaryRow label="Barrio">{neighborhood.name}</SummaryRow>}
          <SummaryRow label="Estado">{dwellingStatusLabels[dwelling.status]}</SummaryRow>
          <SummaryRow label="Luz propia">{electricityText(dwelling.hasElectricity)}</SummaryRow>
          {/* Sin luz propia no hay medidor: la fila sobra. */}
          {dwelling.hasElectricity && (
            <SummaryRow label="Medidor">{dwelling.meterNumber.trim() || "Sin medidor"}</SummaryRow>
          )}
          <SummaryRow label="Vivienda propia">{ownershipText(isOwnedOf(dwelling.ownership)) ?? NOT_GIVEN}</SummaryRow>
          <SummaryRow label="Paredes">{walls}</SummaryRow>
          <SummaryRow label="Techo">{roof}</SummaryRow>
          <SummaryRow label="Piso">{floor}</SummaryRow>
          <SummaryRow label="Agua">{water}</SummaryRow>
          {dwelling.address.trim() && <SummaryRow label="Dirección">{dwelling.address.trim()}</SummaryRow>}
          <SummaryRow label="Ubicación">{dwelling.position ? "Marcada en el mapa" : "Sin marcar"}</SummaryRow>
          {dwelling.note.trim() && <SummaryRow label="Nota">{dwelling.note.trim()}</SummaryRow>}
        </dl>
      </section>

      <section>
        <SummarySectionTitle>{people.length === 1 ? "1 persona" : `${people.length} personas`}</SummarySectionTitle>
        {familiesOf(people).map(({ family, people: familyPeople }, position, families) => (
          <SummaryFamily
            key={family}
            label={families.length > 1 ? familyLabelOf(familyPeople, position) : null}
            isFirst={position === 0}
            people={familyPeople.map(toSummaryPerson)}
          />
        ))}
      </section>

      <section>
        <SummarySectionTitle>
          {photoUrls.length === 0 ? "Sin fotos" : photoUrls.length === 1 ? "1 foto" : `${photoUrls.length} fotos`}
        </SummarySectionTitle>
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
          <SummarySectionTitle>Contacto</SummarySectionTitle>
          <dl className="divide-y divide-border">
            {submitterLabel && <SummaryRow label="Quien llena">{submitterLabel}</SummaryRow>}
            {contactNumber && (
              <SummaryRow label="Para avisar al jefe(a)">
                {`${draft.contactName.trim()}\n${formatInternationalPhone(draft.contactPhone.countryPrefix, contactNumber)}`}
              </SummaryRow>
            )}
          </dl>
        </section>
      )}
    </div>
  );
}
