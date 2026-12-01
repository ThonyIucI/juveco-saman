import type { Ref } from "react";

import { formatShortDate, todayIso } from "@/common/utils/format-date";
import {
  type ISummaryPerson,
  SummaryFamily,
  SummaryRow,
  SummarySectionTitle,
} from "@/modules/census/components/summary-parts";

interface ISummaryRowData {
  key: string;
  label: string;
  /** Con «\n» baja de línea (nombre y celular). */
  value: string;
}

/** Lo que muestra la tarjeta, ya en texto: sale de una vivienda aprobada o de una solicitud. */
export interface ISummaryCardData {
  /** «Vivienda SR-0012» o «Datos por confirmar». */
  heading: string;
  dwellingRows: ISummaryRowData[];
  families: { key: string; label: string | null; people: ISummaryPerson[] }[];
  contactRows: ISummaryRowData[];
}

interface ISummaryCardProps {
  data: ISummaryCardData;
  /** El nodo que se convierte en imagen. */
  ref?: Ref<HTMLDivElement>;
}

/**
 * El resumen de la encuesta en una tarjeta que se convierte en imagen para compartir con la familia
 * (Thony, 2026-11-30: «que se vea ordenado así como se ve en la pantalla del resumen»). Sin fotos:
 * vienen de Drive y no entran en la captura.
 */
export default function SummaryCard({ data, ref }: ISummaryCardProps) {
  const memberCount = data.families.reduce((total, family) => total + family.people.length, 0);
  return (
    <div ref={ref} className="space-y-4 bg-card p-5 text-sm text-foreground">
      <header className="border-b border-border pb-3">
        <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Padrón de viviendas</p>
        <p className="mt-0.5 font-heading text-lg font-semibold text-foreground">{data.heading}</p>
        <p className="text-xs text-muted-foreground">Datos al {formatShortDate(todayIso())}</p>
      </header>

      <section>
        <SummarySectionTitle>Vivienda</SummarySectionTitle>
        <dl className="divide-y divide-border">
          {data.dwellingRows.map((row) => (
            <SummaryRow key={row.key} label={row.label}>
              {row.value}
            </SummaryRow>
          ))}
        </dl>
      </section>

      <section>
        <SummarySectionTitle>{memberCount === 1 ? "1 persona" : `${memberCount} personas`}</SummarySectionTitle>
        {data.families.map((family, position) => (
          <SummaryFamily key={family.key} label={family.label} isFirst={position === 0} people={family.people} />
        ))}
      </section>

      {data.contactRows.length > 0 && (
        <section>
          <SummarySectionTitle>Contacto</SummarySectionTitle>
          <dl className="divide-y divide-border">
            {data.contactRows.map((row) => (
              <SummaryRow key={row.key} label={row.label}>
                {row.value}
              </SummaryRow>
            ))}
          </dl>
        </section>
      )}
    </div>
  );
}
