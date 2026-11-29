import { EActivityType, activityTypeLabels } from "@juveco/shared/activities";
import type { IPublicActivity, IPublicProject } from "@juveco/shared/public";
import { Link } from "@tanstack/react-router";
import { ArrowRight, ClipboardList, Clock } from "lucide-react";

import { formatLongDate } from "@/common/utils/format-date";
import { CENSUS_CALL } from "@/modules/public/data/site";
import { ACTIVITY_ICONS } from "@/modules/public/utils/activity-icons";
import { activityNextDateOf, activityShownDateOf } from "@/modules/public/utils/activity-links";
import { compareByNearest, countdownLabelOf, daysUntil } from "@/modules/public/utils/event-dates";

import AccountsPanel from "./accounts-panel";
import ActivityLink from "./activity-link";
import DateBlock from "./date-block";
import { RevealGroup, RevealItem } from "./reveal";
import SiteSection from "./site-section";

/* Qué hay en la página de cada actividad. */
const detailHint = (activity: IPublicActivity): string =>
  activity.type === EActivityType.CHAMPIONSHIP ? "Resultados y goleadores" : "Premios y ganadores";

/* Estado corto y verdadero según las fechas: lo que falta o que ya pasó. */
const statusOf = (activity: IPublicActivity): string => {
  const nextDate = activityNextDateOf(activity);
  return nextDate ? countdownLabelOf(daysUntil(nextDate)) : "Ya se realizó";
};

/**
 * El evento en curso en el inicio (Thony, 2026-11-25), sobre azul marino a todo el ancho:
 * dos piezas grandes, una por actividad, que llevan a su página, y debajo las cuentas claras
 * con montos por concepto.
 */
export default function EventSection({ event }: { event: IPublicProject }) {
  const activities = [...event.activities].sort((first, second) =>
    compareByNearest(activityShownDateOf(first), activityShownDateOf(second)),
  );
  const facts = [
    formatLongDate(event.startDate),
    event.beneficiaryCount ? `para ${event.beneficiaryCount} niños y niñas` : null,
  ].filter(Boolean);

  return (
    <SiteSection
      tone="navy"
      eyebrow="Eventos en curso"
      title={event.name}
      intro={event.description ?? `${facts.join(", ")}. Estas actividades reúnen los fondos para hacerla posible.`}
    >
      <RevealGroup className="grid gap-4 md:grid-cols-2">
        {/* El censo va primero mientras esté abierto: es lo que cualquiera puede hacer ya. */}
        {CENSUS_CALL.isOpen && (
          <RevealItem>
            <Link
              to="/censo"
              className="group flex min-h-24 items-center gap-3 rounded-xl border border-gold/60 bg-gold/10 p-4 transition-colors hover:border-gold hover:bg-gold/15 md:min-h-32 md:gap-4 md:p-5"
            >
              <span className="flex size-14 shrink-0 items-center justify-center rounded-lg bg-gold text-gold-foreground">
                <ClipboardList aria-hidden className="size-6" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="text-xs font-semibold tracking-widest text-gold uppercase">Abierto ahora</span>
                <span className="mt-1 block font-heading text-xl font-semibold text-white">{CENSUS_CALL.title}</span>
                <span className="mt-1 block text-sm text-white/80">{CENSUS_CALL.text}. Toma unos 5 minutos.</span>
                <span className="mt-1 block text-sm font-semibold text-gold">Llenar el formulario</span>
              </span>
              <ArrowRight
                aria-hidden
                className="size-6 shrink-0 text-white/70 transition-transform group-hover:translate-x-1 group-hover:text-gold motion-reduce:transition-none"
              />
            </Link>
          </RevealItem>
        )}
        {activities.map((activity) => {
          const Icon = ACTIVITY_ICONS[activity.type];
          return (
            <RevealItem key={activity.id}>
              <ActivityLink
                activity={activity}
                className="group flex min-h-24 items-center md:min-h-32 gap-3 rounded-xl border border-white/15 bg-white/5 p-4 md:gap-4 md:p-5 transition-colors hover:border-gold hover:bg-white/10"
              >
                <DateBlock date={activityShownDateOf(activity)} isOnNavy />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5 text-xs font-semibold tracking-widest text-gold uppercase">
                    <Icon aria-hidden className="size-4 shrink-0" />
                    {activityTypeLabels[activity.type]}
                  </span>
                  <span className="mt-1 block font-heading text-xl font-semibold text-white">{activity.name}</span>
                  <span className="mt-1 flex items-center gap-1.5 text-sm font-medium text-gold">
                    <Clock aria-hidden className="size-4 shrink-0" />
                    {statusOf(activity)}
                  </span>
                  <span className="block text-sm text-white/70">{detailHint(activity)}</span>
                </span>
                <ArrowRight
                  aria-hidden
                  className="size-6 shrink-0 text-white/70 transition-transform group-hover:translate-x-1 group-hover:text-gold motion-reduce:transition-none"
                />
              </ActivityLink>
            </RevealItem>
          );
        })}
      </RevealGroup>

      <AccountsPanel event={event} />
    </SiteSection>
  );
}
