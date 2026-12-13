import { cn } from "@juveco/ui/lib/utils";
import {
  type IDwellingInput,
  type IDwellingResource,
  dwellingStatusLabels,
  floorMaterialText,
  ownershipText,
  roofMaterialText,
  wallMaterialText,
  waterSourceText,
} from "@juveco/shared/dwellings";
import {
  EFamilyRelationship,
  type IFamilyMemberResource,
  type IFamilyResource,
  familyNameOf,
  livelihoodLabels,
} from "@juveco/shared/families";
import { ADMINISTRATIVE_LOCATION } from "@juveco/shared/neighborhoods";
import { type IPhone, formatInternationalPhone } from "@juveco/shared/phones";
import type { IPhotoResource } from "@juveco/shared/photos";
import {
  EPersonalDamage,
  EUserCondition,
  conditionLabelOf,
  disabilityLabelOf,
} from "@juveco/shared/user-profiles";
import type { ReactNode } from "react";

import CensusEvidence from "@/modules/dwellings/components/census-evidence";
import { STATUS_SOLID_CLASS } from "@/modules/dwellings/utils/dwelling-status-styles";
import {
  type ICensusEvent,
  formatEventTime,
  formatIsoDate,
  formatLimaDate,
  placeLabelOf,
} from "@/modules/dwellings/utils/census-event";

/*
  La ficha «Empadronamiento familiar y medios de vida» (Thony, 2026-12-01), una por familia y cada
  una desde una hoja nueva. Resumida (Thony, 2026-12-01): las tablas tienen solo las filas de sus
  personas, y lo que no tiene datos no sale (ni la tabla de discapacidad sin nadie con
  discapacidad, ni los daños personales si nadie tiene). La franja oscura del título marca dónde
  empieza cada familia.
*/

const MARK = "X";
const NOT_GIVEN = "No indicado";
const DAMAGES = [EPersonalDamage.INJURED, EPersonalDamage.MISSING, EPersonalDamage.DECEASED] as const;
const DAMAGE_HEADERS: Record<EPersonalDamage, string> = {
  [EPersonalDamage.INJURED]: "Lesionado",
  [EPersonalDamage.MISSING]: "Desaparecido",
  [EPersonalDamage.DECEASED]: "Fallecido",
};

const CELL = "border border-black px-1.5 py-1 align-middle";
const HEAD_CELL = `${CELL} bg-neutral-100 text-center font-bold`;

const surnamesOf = (member: IFamilyMemberResource): string =>
  [member.paternalLastName, member.maternalLastName].filter(Boolean).join(" ");

const monthsText = (months: number | null): string => (months ? `${months} ${months === 1 ? "mes" : "meses"}` : "");

interface IDataItem {
  label: string;
  value: string;
}

/* Etiqueta y valor en dos columnas; solo los que tienen dato. */
function DataGrid({ items }: { items: IDataItem[] }) {
  return (
    <dl className="grid grid-cols-2 gap-x-8 gap-y-1">
      {items.map((item) => (
        <div key={item.label} className="flex gap-2">
          <dt className="w-48 shrink-0 font-bold">{item.label}:</dt>
          <dd className="min-w-0 flex-1 border-b border-dotted border-neutral-400">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}

function SectionTitle({ children }: { children: ReactNode }) {
  return <h3 className="mt-4 mb-2 font-bold underline">{children}</h3>;
}

interface IExtraTableProps {
  title: string;
  valueHeader: string;
  rows: { member: IFamilyMemberResource; value: string }[];
}

/* Gestantes, discapacidad y enfermedades: apellidos, nombres y el dato de cada una. Vacía, no sale. */
function ExtraTable({ title, valueHeader, rows }: IExtraTableProps) {
  if (rows.length === 0) {
    return null;
  }
  return (
    <table className="mb-3 w-full table-fixed border-collapse">
      <thead>
        <tr>
          <th colSpan={3} className={HEAD_CELL}>
            {title}
          </th>
        </tr>
        <tr>
          <th className={HEAD_CELL}>Apellidos</th>
          <th className={HEAD_CELL}>Nombres</th>
          <th className={HEAD_CELL}>{valueHeader}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.member.id}>
            <td className={CELL}>{surnamesOf(row.member)}</td>
            <td className={CELL}>{row.member.firstName}</td>
            <td className={CELL}>{row.value || NOT_GIVEN}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Lo de la vivienda que usa la ficha: de una vivienda registrada o de una solicitud. */
export type TCensusSheetDwelling = IDwellingInput & Pick<IDwellingResource, "code" | "neighborhood" | "photoCount">;

/** A quién llamar: va arriba en las fichas de solicitudes, para colegas de otros pueblos. */
export interface ICensusSheetContact {
  name: string;
  phone: IPhone;
}

interface ICensusSheetProps {
  dwelling: TCensusSheetDwelling;
  /** Cuántas familias hay en la vivienda, para «Familia 2 de 3». */
  familyCount: number;
  family: IFamilyResource;
  /** Su lugar en la vivienda (0, 1…), para «Familia 2 de 3». */
  familyIndex: number;
  event: ICensusEvent;
  /** Las fotos de la vivienda; `undefined` mientras se cargan. */
  photos: IPhotoResource[] | undefined;
  photoUrlOf: (photoId: string) => string;
  /** Delante del código: «Vivienda» o «Solicitud». */
  codeLabel?: string;
  contact?: ICensusSheetContact | null;
  /** Su lugar en el PDF, «2/25» o «2-A/25» si la vivienda tiene varias familias. */
  sheetNumber?: string;
}

/** La ficha de una familia. Al imprimir empieza en una hoja nueva. */
export default function CensusSheet({
  dwelling,
  familyCount,
  family,
  familyIndex,
  event,
  photos,
  photoUrlOf,
  codeLabel = "Vivienda",
  contact = null,
  sheetNumber,
}: ICensusSheetProps) {
  const { members } = family;
  const head = members.find((member) => member.relationship === EFamilyRelationship.HEAD);
  const hasDamages = members.some((member) => member.personalDamage !== null);
  const withCondition = (condition: EUserCondition) =>
    members.filter((member) => member.conditions.includes(condition));

  const pregnantRows = withCondition(EUserCondition.PREGNANT).map((member) => ({
    member,
    value: monthsText(member.gestationMonths),
  }));
  const disabilityRows = withCondition(EUserCondition.DISABILITY).map((member) => ({
    member,
    value: disabilityLabelOf(member) ?? "",
  }));
  const illnessRows = withCondition(EUserCondition.CHRONIC_ILLNESS).map((member) => ({
    member,
    value: member.chronicIllness ?? "",
  }));
  const livelihoods = family.livelihoods.map((livelihood) => livelihoodLabels[livelihood]).join(", ");
  const hasExtra =
    pregnantRows.length + disabilityRows.length + illnessRows.length > 0 || livelihoods !== "" || family.activityType;

  /* Los datos del evento y la dirección solo si se escribieron; la ubicación, siempre. */
  const generalItems: IDataItem[] = [
    { label: "Tipo de emergencia", value: event.emergencyType },
    { label: "Día del evento", value: formatIsoDate(event.eventDate) },
    { label: "Hora del evento", value: formatEventTime(event.eventTime) },
    { label: "Fecha del empadronamiento", value: formatLimaDate(family.createdAt) },
    { label: "Departamento", value: ADMINISTRATIVE_LOCATION.department },
    { label: "Provincia", value: ADMINISTRATIVE_LOCATION.province },
    { label: "Distrito", value: ADMINISTRATIVE_LOCATION.district },
    { label: "Caserío", value: placeLabelOf(dwelling.neighborhood) },
    { label: "Dirección", value: dwelling.address ?? "" },
  ].filter((item) => item.value !== "");

  const dwellingItems: IDataItem[] = [
    { label: "Condición", value: dwellingStatusLabels[dwelling.status] },
    { label: "Vivienda propia", value: ownershipText(dwelling.isOwned) ?? NOT_GIVEN },
    { label: "Techo", value: roofMaterialText(dwelling.roofMaterial, dwelling.roofMaterialOther) ?? NOT_GIVEN },
    { label: "Paredes", value: wallMaterialText(dwelling.wallMaterial, dwelling.wallMaterialOther) ?? NOT_GIVEN },
    { label: "Piso", value: floorMaterialText(dwelling.floorMaterial, dwelling.floorMaterialOther) ?? NOT_GIVEN },
    { label: "Agua", value: waterSourceText(dwelling.waterSource, dwelling.waterSourceOther) ?? NOT_GIVEN },
    { label: "Luz propia", value: dwelling.hasElectricity ? "Sí" : "No" },
  ];

  /*
    Lo que no tiene lugar en el formato (Thony, 2026-12-01): la nota de la vivienda y, de cada
    integrante, el detalle de sus condiciones o una condición que no tiene tabla («Dio a luz
    recientemente»).
  */
  const notedMembers = members.filter(
    (member) => member.conditionNote || member.conditions.includes(EUserCondition.POSTPARTUM),
  );
  const hasObservations = Boolean(dwelling.note) || notedMembers.length > 0;

  const extraItems: IDataItem[] = [
    { label: "Medios de vida", value: livelihoods },
    { label: "Tipo de actividad", value: family.activityType ?? "" },
  ].filter((item) => item.value !== "");

  return (
    /* El borde de 10 mm es el margen de la hoja impresa: en pantalla se ve igual que en papel. */
    <section className="census-sheet-page rounded-sm bg-white p-[10mm] shadow-sm">
      {/* La franja marca dónde empieza cada familia. */}
      {/*
        La franja azul con el título y, al lado y fuera de ella, la etiqueta de la vivienda con el
        color de su estado (Thony, 2026-12-09): dentro de la franja casi no tenía contraste.
      */}
      <header className="mb-4 flex items-stretch gap-2">
        {/* El número a la izquierda, en su caja gris, para ubicarse al revisar el PDF (Thony, 2026-12-13). */}
        {sheetNumber && (
          <div className="census-sheet-title flex shrink-0 flex-col items-center justify-center rounded-sm bg-neutral-200 px-4 py-1.5 text-black">
            <span className="text-xs">N.º</span>
            <span className="text-base font-bold tabular-nums">{sheetNumber}</span>
          </div>
        )}
        <div className="census-sheet-title flex min-w-0 flex-1 items-center justify-between gap-x-6 rounded-sm bg-[#002060] px-4 py-2.5 text-white">
          <div>
            <h2 className="text-sm font-bold tracking-wide">EMPADRONAMIENTO FAMILIAR Y MEDIOS DE VIDA</h2>
            <p className="text-base font-bold">{familyNameOf(head)}</p>
          </div>
          {familyCount > 1 && (
            <span className="text-xs">
              Familia: <span className="font-bold">{`${familyIndex + 1} de ${familyCount}`}</span>
            </span>
          )}
        </div>
        <dl
          className={cn(
            "census-sheet-title flex shrink-0 flex-col justify-center rounded-sm px-4 py-1.5 text-xs leading-snug",
            STATUS_SOLID_CLASS[dwelling.status],
          )}
        >
          <div className="flex gap-1">
            <dt>{`${codeLabel}:`}</dt>
            <dd className="font-bold">{dwelling.code}</dd>
          </div>
          <div className="flex gap-1">
            <dt>Estado:</dt>
            <dd className="font-bold">{dwellingStatusLabels[dwelling.status]}</dd>
          </div>
          {/* El número arriba, a la vista (Thony, 2026-12-09): solo en las fichas de solicitudes. */}
          {contact && (
            <>
              <div className="flex gap-1">
                <dt>Contacto:</dt>
                <dd className="font-bold tabular-nums">
                  {formatInternationalPhone(contact.phone.countryPrefix, contact.phone.number)}
                </dd>
              </div>
              <div className="flex gap-1">
                <dt>Nombre:</dt>
                <dd>{contact.name}</dd>
              </div>
            </>
          )}
        </dl>
      </header>

      <SectionTitle>DATOS GENERALES</SectionTitle>
      <DataGrid items={generalItems} />

      <SectionTitle>{`PERSONAS (${members.length})`}</SectionTitle>
      <table className="w-full table-fixed border-collapse">
        <thead>
          <tr>
            <th rowSpan={hasDamages ? 2 : 1} className={cn(HEAD_CELL, "w-[22%]")}>
              Apellidos
            </th>
            <th rowSpan={hasDamages ? 2 : 1} className={cn(HEAD_CELL, "w-[22%]")}>
              Nombres
            </th>
            <th rowSpan={hasDamages ? 2 : 1} className={cn(HEAD_CELL, "w-[11%]")}>
              DNI
            </th>
            <th rowSpan={hasDamages ? 2 : 1} className={cn(HEAD_CELL, "w-[13%]")}>
              Fecha de nacimiento
            </th>
            <th rowSpan={hasDamages ? 2 : 1} className={cn(HEAD_CELL, "w-[7%]")}>
              Edad
            </th>
            {hasDamages && (
              <th colSpan={DAMAGES.length} className={HEAD_CELL}>
                Daños personales
              </th>
            )}
          </tr>
          {hasDamages && (
            <tr>
              {DAMAGES.map((damage) => (
                <th key={damage} className={HEAD_CELL}>
                  {DAMAGE_HEADERS[damage]}
                </th>
              ))}
            </tr>
          )}
        </thead>
        <tbody>
          {members.map((member) => (
            <tr key={member.id}>
              <td className={CELL}>{surnamesOf(member)}</td>
              <td className={CELL}>{member.firstName}</td>
              <td className={cn(CELL, "text-center tabular-nums")}>{member.documentNumber ?? ""}</td>
              <td className={cn(CELL, "text-center tabular-nums")}>{formatIsoDate(member.birthDate)}</td>
              <td className={cn(CELL, "text-center tabular-nums")}>{member.age ?? ""}</td>
              {hasDamages &&
                DAMAGES.map((damage) => (
                  <td key={damage} className={cn(CELL, "text-center font-bold")}>
                    {member.personalDamage === damage ? MARK : ""}
                  </td>
                ))}
            </tr>
          ))}
        </tbody>
      </table>
      {!hasDamages && <p className="mt-1">Daños personales: ninguno.</p>}

      <SectionTitle>VIVIENDA</SectionTitle>
      <DataGrid items={dwellingItems} />

      {hasExtra && (
        <>
          <SectionTitle>INFORMACIÓN ADICIONAL DE LA FAMILIA</SectionTitle>
          <ExtraTable title="GESTANTES" valueHeader="Tiempo de gestación" rows={pregnantRows} />
          <ExtraTable title="PERSONAS CON DISCAPACIDAD" valueHeader="Tipo de discapacidad" rows={disabilityRows} />
          <ExtraTable title="ENFERMEDADES CRÓNICAS" valueHeader="Tipo de enfermedad" rows={illnessRows} />
          {extraItems.length > 0 && <DataGrid items={extraItems} />}
        </>
      )}

      {hasObservations && (
        <>
          <SectionTitle>OBSERVACIONES</SectionTitle>
          {dwelling.note && (
            <div className="mb-3 flex gap-2">
              <span className="w-48 shrink-0 font-bold">De la vivienda:</span>
              <p className="min-w-0 flex-1 whitespace-pre-line">{dwelling.note}</p>
            </div>
          )}
          {notedMembers.length > 0 && (
            <table className="mb-3 w-full table-fixed border-collapse">
              <thead>
                <tr>
                  <th colSpan={4} className={HEAD_CELL}>
                    DE LOS INTEGRANTES
                  </th>
                </tr>
                <tr>
                  <th className={cn(HEAD_CELL, "w-[20%]")}>Apellidos</th>
                  <th className={cn(HEAD_CELL, "w-[18%]")}>Nombres</th>
                  <th className={cn(HEAD_CELL, "w-[24%]")}>Condiciones</th>
                  <th className={HEAD_CELL}>Observación</th>
                </tr>
              </thead>
              <tbody>
                {notedMembers.map((member) => (
                  <tr key={member.id}>
                    <td className={CELL}>{surnamesOf(member)}</td>
                    <td className={CELL}>{member.firstName}</td>
                    <td className={CELL}>
                      {member.conditions.map((condition) => conditionLabelOf(condition, member)).join(", ")}
                    </td>
                    <td className={cn(CELL, "whitespace-pre-line")}>{member.conditionNote ?? ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </>
      )}

      <CensusEvidence
        photoUrlOf={photoUrlOf}
        codeLabel={codeLabel}
        dwellingCode={dwelling.code}
        photoCount={dwelling.photoCount}
        photos={photos}
      />
    </section>
  );
}
