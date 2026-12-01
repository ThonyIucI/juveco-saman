import { Badge } from "@juveco/ui/components/badge";
import { Star } from "lucide-react";
import type { ReactNode } from "react";

/**
 * Las piezas del resumen de la encuesta: la misma vista en la encuesta antes de enviar y en la
 * imagen que se comparte con la familia (Thony, 2026-11-30: «que se vea ordenado así como se ve en
 * la pantalla del resumen»). Cada dato con su etiqueta; nada pegado con puntos.
 */

export const SUMMARY_MISSING = <span className="font-normal text-muted-foreground">No indicado</span>;

export function SummarySectionTitle({ children }: { children: ReactNode }) {
  return <h3 className="font-heading text-base font-semibold text-foreground">{children}</h3>;
}

/* Una fila de la vivienda o del contacto: etiqueta a la izquierda, valor a la derecha. */
export function SummaryRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-4 py-2">
      <dt className="shrink-0 text-muted-foreground">{label}</dt>
      {/* Nombre y celular en dos líneas, no pegados con un punto. */}
      <dd className="text-right font-medium whitespace-pre-line text-foreground">{children}</dd>
    </div>
  );
}

const PersonField = ({ label, children }: { label: string; children: ReactNode }) => (
  <>
    <dt className="text-muted-foreground">{label}</dt>
    <dd className="text-right font-medium text-foreground">{children}</dd>
  </>
);

/** Una persona ya lista para mostrar: cada dato en texto, `null` si falta. */
export interface ISummaryPerson {
  key: string;
  name: string;
  isHead: boolean;
  role: string;
  gender: string | null;
  /** «12 años (09 may 2014)». */
  age: string | null;
  documentNumber: string | null;
  phone: string | null;
  conditions: string[];
}

/* Una persona: su nombre y, debajo, cada dato con su etiqueta. */
export function SummaryPersonItem({ person }: { person: ISummaryPerson }) {
  return (
    <li className="py-3">
      <p className="flex items-center gap-1.5 font-semibold text-foreground">
        {person.name}
        {person.isHead && <Star aria-label="Jefe(a) de hogar" className="size-4 shrink-0 fill-primary text-primary" />}
      </p>
      <dl className="mt-1.5 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
        <PersonField label="Parentesco">{person.role}</PersonField>
        <PersonField label="Género">{person.gender ?? SUMMARY_MISSING}</PersonField>
        <PersonField label="Edad">{person.age ?? SUMMARY_MISSING}</PersonField>
        <PersonField label="DNI">
          {person.documentNumber ?? <span className="font-normal text-muted-foreground">Sin DNI</span>}
        </PersonField>
        {person.phone && <PersonField label="Celular">{person.phone}</PersonField>}
        {person.conditions.length > 0 && (
          <PersonField label="Condiciones">
            <span className="flex flex-wrap justify-end gap-1">
              {person.conditions.map((condition) => (
                <Badge key={condition} color="orange">
                  {condition}
                </Badge>
              ))}
            </span>
          </PersonField>
        )}
      </dl>
    </li>
  );
}

interface ISummaryFamilyProps {
  /** El nombre de la familia; `null` con una sola familia (no se marca nada). */
  label: string | null;
  isFirst: boolean;
  people: ISummaryPerson[];
}

/* Una familia: con dos o más, cada una empieza con su línea y su nombre. */
export function SummaryFamily({ label, isFirst, people }: ISummaryFamilyProps) {
  return (
    <div className={isFirst ? undefined : "mt-2 border-t-2 border-border pt-2"}>
      {label && <p className="pt-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">{label}</p>}
      <ul className="divide-y divide-border">
        {people.map((person) => (
          <SummaryPersonItem key={person.key} person={person} />
        ))}
      </ul>
    </div>
  );
}

/** «12 años (09 may 2014)», «Menos de 1 año (…)». */
export const ageLabel = (age: number, birthDateText: string): string => {
  const years = age === 0 ? "Menos de 1 año" : age === 1 ? "1 año" : `${age} años`;
  return `${years} (${birthDateText})`;
};
