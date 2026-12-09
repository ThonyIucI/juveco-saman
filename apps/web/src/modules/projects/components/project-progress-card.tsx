import type { IProjectProgress, IProjectResource } from "@juveco/shared/projects";
import { formatSoles } from "@juveco/shared/money";
import type { ReactNode } from "react";

/* Línea vertical entre grupos; en celular van uno debajo del otro, sin línea. */
const DIVIDED = "sm:border-l sm:border-border sm:pl-4";

interface IProjectProgressCardProps {
  project: Pick<IProjectResource, "goalAmount" | "beneficiaryCount">;
  progress: IProjectProgress;
}

/**
 * KPIs del proyecto en dos cards (Thony, 2026-12-09): la de color con el total (lo ganado hasta hoy
 * contra la meta) y la blanca con el resumen de actividades y de aportes. Así la pestaña Aportes
 * no repite otra fila de KPIs.
 */
export default function ProjectProgressCard({ project, progress }: IProjectProgressCardProps) {
  const { goalAmount, beneficiaryCount } = project;
  const percent = goalAmount ? Math.min(100, Math.max(0, Math.round((progress.currentProfit / goalAmount) * 100))) : null;
  /* `collected` ya trae el dinero de los aportes: acá va solo lo de las actividades. */
  const activitiesCollected = progress.collected - progress.contributions;

  return (
    <div className="grid gap-3 font-normal lg:grid-cols-[1fr_2fr]">
      <section className="space-y-3 rounded-sm border border-primary/20 bg-primary/8 p-4">
        <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
          <div>
            <p className="text-sm text-muted-foreground">Ganado hasta hoy</p>
            <p className="font-heading text-2xl font-semibold text-foreground tabular-nums">
              {formatSoles(progress.currentProfit)}
            </p>
          </div>
          {goalAmount !== null && (
            <p className="text-sm text-muted-foreground tabular-nums">
              Meta <span className="font-medium text-foreground">{formatSoles(goalAmount)}</span>
            </p>
          )}
        </div>

        {percent !== null && (
          <div className="space-y-1.5">
            <div
              role="progressbar"
              aria-label="Avance contra la meta"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={percent}
              className="h-2 overflow-hidden rounded-full bg-card"
            >
              <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${percent}%` }} />
            </div>
            <p className="text-xs text-muted-foreground tabular-nums">{percent}% de la meta</p>
          </div>
        )}

        {beneficiaryCount !== null && (
          <p className="text-sm text-muted-foreground tabular-nums">
            Beneficiarios <span className="font-medium text-foreground">{beneficiaryCount}</span>
          </p>
        )}
      </section>

      {/* Actividades solo con Ingresos y Egresos (Thony, 2026-12-09): «Por cobrar» confundía. */}
      {/*
        Compras va aparte (Thony, 2026-12-09): solo las del proyecto en sí. Las de una actividad
        ya suman en sus Egresos.
      */}
      <section className="grid gap-4 rounded-sm border border-border bg-card p-4 sm:grid-cols-[2fr_1fr_1fr]">
        <KpiGroup title="Actividades" className="grid-cols-2">
          <Kpi label="Ingresos" value={formatSoles(activitiesCollected)} />
          <Kpi label="Egresos" value={formatSoles(progress.purchasedPrizes + progress.expenses)} />
        </KpiGroup>
        <KpiGroup title="Aportes" className="grid-cols-1" wrapperClassName={DIVIDED}>
          <Kpi label="Dinero recibido" value={formatSoles(progress.contributions)} />
        </KpiGroup>
        <KpiGroup title="Compras" className="grid-cols-1" wrapperClassName={DIVIDED}>
          <Kpi label="Total" value={formatSoles(progress.projectPurchases)} />
        </KpiGroup>
      </section>
    </div>
  );
}

interface IKpiGroupProps {
  title: string;
  /** Columnas de la grilla de KPIs. */
  className: string;
  wrapperClassName?: string;
  children: ReactNode;
}

function KpiGroup({ title, className, wrapperClassName = "", children }: IKpiGroupProps) {
  return (
    <div className={`space-y-2 ${wrapperClassName}`}>
      <h3 className="text-sm font-medium text-foreground">{title}</h3>
      <dl className={`grid gap-3 text-sm ${className}`}>{children}</dl>
    </div>
  );
}

function Kpi({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-heading text-base font-semibold text-foreground tabular-nums">{value}</dd>
    </div>
  );
}
