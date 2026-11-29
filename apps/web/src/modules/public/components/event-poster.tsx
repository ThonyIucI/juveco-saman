import { cn } from "@juveco/ui/lib/utils";
import type { IPublicProject } from "@juveco/shared/public";
import { Link } from "@tanstack/react-router";
import { ChevronRight, ClipboardList, Gift } from "lucide-react";
import type { ReactNode } from "react";

import { formatWeekdayDate } from "@/common/utils/format-date";
import { CENSUS_CALL } from "@/modules/public/data/site";
import { ACTIVITY_ICONS } from "@/modules/public/utils/activity-icons";
import { activityShownDateOf } from "@/modules/public/utils/activity-links";
import { compareByNearest, daysUntil } from "@/modules/public/utils/event-dates";
import { scrollToSection } from "@/modules/public/utils/scroll";

import ActivityLink from "./activity-link";
import DateBlock from "./date-block";

const ROW_CLASS =
  "flex min-h-16 items-center gap-3 rounded-lg border border-border bg-muted/40 p-2.5 text-left transition-colors hover:border-primary hover:bg-muted";

/** Cuánto falta, como pastilla: «en 24 días», «mañana», «hoy»; ya pasada, «terminó». */
function CountdownBadge({ date }: { date: string }) {
  const days = daysUntil(date);
  const label = days < 0 ? "Terminó" : days === 0 ? "Hoy" : days === 1 ? "Mañana" : `En ${days} días`;
  return (
    <span
      className={cn(
        "shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap tabular-nums",
        days < 0 ? "bg-muted text-muted-foreground" : "bg-gold text-gold-foreground",
      )}
    >
      {label}
    </span>
  );
}

/** Una fila: fecha (o ícono), el nombre a todo el ancho y a la derecha su pastilla. */
function PosterRow({ lead, title, subtitle, badge }: { lead: ReactNode; title: string; subtitle: ReactNode; badge: ReactNode }) {
  return (
    <>
      {lead}
      <span className="min-w-0 flex-1">
        <span className="block font-semibold text-foreground">{title}</span>
        <span className="flex items-center gap-1.5 text-sm text-muted-foreground">{subtitle}</span>
      </span>
      {badge}
    </>
  );
}

/**
 * «Eventos en curso»: una tarjeta blanca que monta sobre el borde inferior del carrusel. Cada
 * cosa cuenta por separado, con su fecha y su cuenta regresiva (Thony, 2026-11-29: el
 * campeonato y el bingo son para la chocolatada, pero la gente los ve como eventos aparte). El
 * censo va primero mientras esté abierto: es lo que se puede hacer ya.
 */
export default function EventPoster({ event }: { event: IPublicProject }) {
  /* El evento y sus actividades, cada uno con su fecha: lo más cercano arriba, lo lejano abajo. */
  const rows = [
    { key: event.id, date: event.startDate, activity: null },
    ...event.activities.map((activity) => ({ key: activity.id, date: activityShownDateOf(activity), activity })),
  ].sort((first, second) => compareByNearest(first.date, second.date));

  return (
    <div className="rounded-xl border border-border bg-card p-3 shadow-elevated md:p-4">
      <p className="mb-2.5 px-1 text-xs font-semibold tracking-widest text-primary uppercase dark:text-blue-400">
        Eventos en curso
      </p>
      <ul className="grid gap-2 md:grid-cols-2">
        {CENSUS_CALL.isOpen && (
          <li>
            <Link to="/censo" className={cn(ROW_CLASS, "border-primary/40 bg-primary/5")}>
              <PosterRow
                lead={
                  <span className="flex size-14 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                    <ClipboardList aria-hidden className="size-6" />
                  </span>
                }
                title={CENSUS_CALL.title}
                subtitle={CENSUS_CALL.text}
                badge={
                  <span className="flex shrink-0 items-center gap-0.5 rounded-full bg-primary px-2.5 py-1 text-xs font-semibold text-primary-foreground">
                    Llenar
                    <ChevronRight aria-hidden className="size-3.5" />
                  </span>
                }
              />
            </Link>
          </li>
        )}

        {rows.map(({ key, date, activity }) => {
          if (!activity) {
            return (
              <li key={key}>
                <button type="button" onClick={() => scrollToSection("evento")} className={cn(ROW_CLASS, "w-full cursor-pointer")}>
                  <PosterRow
                    lead={<DateBlock date={date} />}
                    title={event.name}
                    subtitle={
                      event.beneficiaryCount ? (
                        <>
                          <Gift aria-hidden className="size-4 shrink-0 text-gold-ink" />
                          {event.beneficiaryCount} niños y niñas
                        </>
                      ) : (
                        formatWeekdayDate(date)
                      )
                    }
                    badge={<CountdownBadge date={date} />}
                  />
                </button>
              </li>
            );
          }
          const Icon = ACTIVITY_ICONS[activity.type];
          return (
            <li key={key}>
              <ActivityLink activity={activity} className={ROW_CLASS}>
                <PosterRow
                  lead={<DateBlock date={date} />}
                  title={activity.name}
                  subtitle={
                    <>
                      <Icon aria-hidden className="size-4 shrink-0 text-primary dark:text-blue-400" />
                      {formatWeekdayDate(date)}
                    </>
                  }
                  badge={<CountdownBadge date={date} />}
                />
              </ActivityLink>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
