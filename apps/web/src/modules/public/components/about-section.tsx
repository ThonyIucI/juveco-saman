import { BOARD, FUNCTIONS, SITE } from "@/modules/public/data/site";

import Expandable from "./expandable";
import { Reveal, RevealGroup, RevealItem } from "./reveal";
import SiteSection from "./site-section";

/* «Genaro More Chapilliquen» → «GM»: primer nombre y primer apellido (el segundo de cuatro palabras). */
const initialsOf = (name: string): string => {
  const words = name.split(" ").filter(Boolean);
  const lastName = words.length >= 4 ? words[2] : words[1];
  return `${words[0]?.charAt(0) ?? ""}${lastName?.charAt(0) ?? ""}`.toUpperCase();
};

/** Nosotros: qué es la Juveco, qué hace y quiénes forman la directiva (tras «Ver directiva»). Todo en filas compactas. */
export default function AboutSection() {
  return (
    <SiteSection id="nosotros" eyebrow="Nosotros" title="Somos la Junta Vecinal Comunal de Samán">
      <div className="grid gap-6 md:gap-10 lg:grid-cols-2 lg:gap-16">
        <Reveal className="space-y-4 text-base leading-relaxed text-foreground">
          {SITE.about.map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
        </Reveal>

        <RevealGroup className="divide-y divide-border border-y border-border">
          {FUNCTIONS.map(({ icon: Icon, title, text }) => (
            <RevealItem key={title} className="flex items-start gap-3 py-3">
              <Icon aria-hidden className="mt-0.5 size-5 shrink-0 text-primary" />
              <div>
                <h3 className="text-base font-medium text-foreground">{title}</h3>
                <p className="text-sm text-muted-foreground">{text}</p>
              </div>
            </RevealItem>
          ))}
        </RevealGroup>
      </div>

      {BOARD.length > 0 && (
        <Expandable label="Ver directiva" className="mt-4 md:mt-8">
          <h3 className="pt-4 font-heading text-xl font-semibold text-foreground">Directiva {SITE.term}</h3>
          {/*
            Tarjetas de equipo en vez de tabla (Thony, 2026-11-29): iniciales, nombre, cargo y una
            línea de qué hace. En celular, una fila por persona; en escritorio, 4 por fila (2 filas).
          */}
          <RevealGroup className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4 lg:gap-3">
            {BOARD.map((member) => (
              <RevealItem
                key={member.role}
                className="flex items-start gap-3 rounded-lg border border-border bg-card p-3 lg:flex-col lg:gap-2 lg:p-4"
              >
                <span
                  aria-hidden
                  className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary dark:text-blue-400"
                >
                  {initialsOf(member.name)}
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold tracking-wide text-primary uppercase dark:text-blue-400">{member.role}</p>
                  <p className="text-base font-medium text-foreground">{member.name}</p>
                  <p className="text-sm text-muted-foreground">{member.duty}</p>
                </div>
              </RevealItem>
            ))}
          </RevealGroup>
        </Expandable>
      )}
    </SiteSection>
  );
}
