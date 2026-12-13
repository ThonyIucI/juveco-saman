import { cn } from "@juveco/ui/lib/utils";
import { activityItemLabels, activityTypeLabels } from "@juveco/shared/activities";
import { formatQuantity } from "@juveco/shared/articles";
import { formatSoles, roundSoles } from "@juveco/shared/money";
import { ADMINISTRATIVE_LOCATION } from "@juveco/shared/neighborhoods";
import { titleCaseName } from "@juveco/shared/people";
import {
  EReportAudience,
  type IProjectReport,
  type IReportActivity,
  type IReportArticleContribution,
  type IReportContributions,
  type IReportContributor,
  type TReportAudience,
  reportAudienceLabels,
} from "@juveco/shared/project-report";
import { type IProjectProgress, projectTypeLabels } from "@juveco/shared/projects";
import type { ReactNode } from "react";

import { formatLongDate } from "@/common/utils/format-date";

/* Azul marino de la tinta del logo, como la franja de las fichas de empadronamiento. */
const BRAND_CLASS = "bg-[#002060] text-white";

const ORGANIZATION_NAME = "JUVECO Samán";

const signed = (value: number) => (value < 0 ? `− ${formatSoles(Math.abs(value))}` : formatSoles(value));

/* Todo lo que salió: premios, gastos de las actividades (con sus compras) y compras del proyecto. */
const spentOf = (progress: IProjectProgress) =>
  roundSoles(progress.purchasedPrizes + progress.expenses + progress.projectPurchases);

interface IAmountRow {
  label: string;
  /** Para mostrar el concepto con formato (por ejemplo, negocio y encargado); si no, `label`. */
  labelNode?: ReactNode;
  amount: number;
  /** Una columna más entre el concepto y el monto (por ejemplo, «25 cartillas»). */
  detail?: string;
  /** Va entre paréntesis después del concepto. */
  note?: string | null;
}

/** La nota en gris y entre paréntesis, después del concepto (Thony, 2026-12-09). */
function NoteText({ note }: { note?: string | null }) {
  return note ? <span className="text-[#6B7280]"> ({note})</span> : null;
}

interface IAmountTableProps {
  title: string;
  rows: IAmountRow[];
  total: number;
  totalLabel: string;
  /** Encabezados: [concepto, monto] o, con columna de detalle, [concepto, detalle, monto]. */
  headers?: [string, string] | [string, string, string];
  emptyText?: string;
}

/** Una tabla de conceptos con su total al final. */
function AmountTable({ title, rows, total, totalLabel, headers, emptyText = "Sin movimientos." }: IAmountTableProps) {
  const hasDetail = headers?.length === 3;
  return (
    <section className="report-block space-y-1.5">
      <h3 className="text-[10px] font-bold uppercase tracking-wider text-[#002060]">{title}</h3>
      <table className="w-full border-collapse text-[11.5px] tabular-nums">
        {headers && (
          <thead>
            <tr className="report-tint bg-[#EEF2F8] text-left text-[10px] uppercase tracking-wide text-[#3B4A66]">
              {headers.map((header, index) => (
                <th key={header} className={cn("px-2.5 py-1.5 font-semibold", index > 0 && "text-right")}>
                  {header}
                </th>
              ))}
            </tr>
          </thead>
        )}
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={hasDetail ? 3 : 2} className="px-2.5 py-1.5 text-[#6B7280]">
                {emptyText}
              </td>
            </tr>
          ) : (
            rows.map((row, index) => (
              <tr key={`${row.label}-${index}`} className="border-b border-[#E5E7EB]">
                <td className="px-2.5 py-1.5">
                  {row.labelNode ?? row.label}
                  <NoteText note={row.note} />
                </td>
                {hasDetail && (
                  <td className="px-2.5 py-1.5 text-right align-top whitespace-nowrap text-[#4B5563]">{row.detail ?? "-"}</td>
                )}
                <td className="px-2.5 py-1.5 text-right align-top whitespace-nowrap">{formatSoles(row.amount)}</td>
              </tr>
            ))
          )}
        </tbody>
        <tfoot>
          <tr className="font-bold">
            <td className="px-2.5 pt-2" colSpan={hasDetail ? 2 : 1}>
              {totalLabel}
            </td>
            <td className="px-2.5 pt-2 text-right whitespace-nowrap">{formatSoles(total)}</td>
          </tr>
        </tfoot>
      </table>
    </section>
  );
}

interface IKpi {
  label: string;
  value: number;
  isResult?: boolean;
}

/** Tres cifras grandes: lo que entró, lo que salió y lo que queda. */
function KpiStrip({ kpis }: { kpis: IKpi[] }) {
  return (
    <dl className="grid grid-cols-3 divide-x divide-[#D6DDEA] rounded-sm border border-[#D6DDEA]">
      {kpis.map(({ label, value, isResult }) => (
        <div key={label} className={cn("px-4 py-3", isResult && "report-tint bg-[#EEF2F8]")}>
          <dt className="text-[10px] font-semibold uppercase tracking-wider text-[#3B4A66]">{label}</dt>
          <dd
            className={cn(
              "mt-0.5 font-heading text-[20px] font-bold tabular-nums",
              value < 0 ? "text-[#B42318]" : "text-[#111827]",
            )}
          >
            {signed(value)}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** La línea final de un bloque: ganancia o saldo, resaltada. */
function ResultRow({ label, value }: { label: string; value: number }) {
  return (
    <div
      className={cn(
        "report-tint flex items-center justify-between rounded-sm px-2.5 py-2 text-[13px] font-bold tabular-nums",
        BRAND_CLASS,
      )}
    >
      <span>{label}</span>
      <span>{signed(value)}</span>
    </div>
  );
}

interface IActivityBlockProps {
  activity: IReportActivity;
  /** Solo los de esta actividad, con los premios donados (Thony, 2026-12-13). */
  contributions: IReportContributions;
}

/** Ingresos, egresos y aportes de una actividad, para la directiva. */
function ActivityBlock({ activity, contributions }: IActivityBlockProps) {
  const { balance } = activity;
  const labels = activityItemLabels[activity.type];
  const sales = roundSoles(balance.collected - balance.incomes);
  const hasDeliveries = activity.deliveries.length > 0;

  const incomeRows: IAmountRow[] = [
    ...(!hasDeliveries && sales > 0 ? [{ label: labels.sales, amount: sales }] : []),
    ...activity.incomes,
  ];
  /* Los premios comprados ya vienen uno por uno («Premio: …») al inicio de los egresos. */
  const expenseRows: IAmountRow[] = activity.expenses;
  const deliveredItems = activity.deliveries.reduce((total, delivery) => total + delivery.itemCount, 0);

  return (
    <section className="report-activity space-y-3 border-t-2 border-[#002060] pt-3">
      <header className="flex items-baseline justify-between gap-4">
        <h2 className="font-heading text-[15px] font-bold text-[#111827]">{activity.name}</h2>
        <p className="text-[11px] text-[#4B5563]">
          {activityTypeLabels[activity.type]}, {formatLongDate(activity.eventDate)}
        </p>
      </header>

      {hasDeliveries && (
        <AmountTable
          title={`${labels.sales}: entregas del equipo`}
          headers={["Persona", `Equivale a`, "Entregado"]}
          rows={activity.deliveries.map((delivery) => ({
            label: titleCaseName(delivery.name),
            note: delivery.note,
            amount: delivery.amount,
            detail: `${delivery.itemCount} ${delivery.itemCount === 1 ? labels.singular : labels.plural}`,
          }))}
          total={sales}
          totalLabel={`Total (${deliveredItems} ${labels.plural})`}
        />
      )}

      {(!hasDeliveries || activity.incomes.length > 0) && (
        <AmountTable
          title={hasDeliveries ? "Otros ingresos" : "Ingresos"}
          rows={incomeRows}
          total={hasDeliveries ? balance.incomes : balance.collected}
          totalLabel={hasDeliveries ? "Total otros ingresos" : "Total ingresos"}
        />
      )}

      <AmountTable title="Egresos" rows={expenseRows} total={roundSoles(balance.purchasedPrizes + balance.expenses)} totalLabel="Total egresos" />

      <ResultRow label={`Ganancia de ${activity.name}`} value={balance.currentProfit} />

      {balance.donatedPrizeCount > 0 && (
        <p className="text-[10.5px] text-[#4B5563]">
          Además, {balance.donatedPrizeCount === 1 ? "1 premio donado" : `${balance.donatedPrizeCount} premios donados`}, que
          no restan.
        </p>
      )}

      <ContributionTables contributions={contributions} isNoteShown isInsideActivity />
    </section>
  );
}

const EVENT_CONTRIBUTIONS_SUBTITLE = "Para el evento, sin actividad";

const isEmptyContributions =({ money, articles }: IReportContributions) => money.length === 0 && articles.length === 0;

/** Los aportes cuya actividad cumple la condición (`null`: el evento en sí). */
const pickContributions = (
  { money, articles }: IReportContributions,
  isPicked: (activityId: string | null) => boolean,
): IReportContributions => ({
  money: money.filter((row) => isPicked(row.activityId)),
  articles: articles.filter((row) => isPicked(row.activityId)),
});

const contributionsOfActivity = (contributions: IReportContributions, activityId: string) =>
  pickContributions(contributions, (id) => id === activityId);

/* Los del evento en sí; si su actividad no está en el balance, también van acá para no perderlos. */
const eventContributionsOf = (report: IProjectReport) => {
  const activityIds = new Set(report.activities.map(({ id }) => id));
  return pickContributions(report.contributions, (id) => id === null || !activityIds.has(id));
};

const contributorText = ({ person, organization }: IReportContributor) =>
  organization ? `${titleCaseName(organization)} de ${titleCaseName(person)}` : titleCaseName(person);

/** El negocio en 500 y su encargado seguido en 400: «Bodega Rosita de Rosa Pérez». */
function ContributorName({ contributor }: { contributor: IReportContributor }) {
  const person = titleCaseName(contributor.person);
  if (!contributor.organization) {
    return <span className="font-normal">{person}</span>;
  }
  return (
    <>
      <span className="font-medium">{titleCaseName(contributor.organization)}</span>{" "}
      <span className="font-normal">de {person}</span>
    </>
  );
}

/** Quién dio qué artículos: sin montos, cada artículo con su cantidad. */
function ArticleContributionsTable({
  title,
  rows,
  isNoteShown,
}: {
  title: string;
  rows: IReportArticleContribution[];
  isNoteShown: boolean;
}) {
  return (
    <section className="report-block space-y-1.5">
      <h3 className="text-[10px] font-bold uppercase tracking-wider text-[#002060]">{title}</h3>
      <table className="w-full border-collapse text-[11.5px] tabular-nums">
        <thead>
          <tr className="report-tint bg-[#EEF2F8] text-left text-[10px] uppercase tracking-wide text-[#3B4A66]">
            <th className="px-2.5 py-1.5 font-semibold">Aportante</th>
            <th className="px-2.5 py-1.5 font-semibold">Artículos</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={`${contributorText(row.contributor)}-${index}`} className="border-b border-[#E5E7EB] align-top">
              <td className="px-2.5 py-1.5">
                <ContributorName contributor={row.contributor} />
                {isNoteShown && <NoteText note={row.note} />}
              </td>
              <td className="px-2.5 py-1.5">
                {row.articles.map((article) => (
                  <p key={article.name}>
                    {article.name}: {formatQuantity(article.quantity, article.unit)}
                  </p>
                ))}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

interface IContributionTablesProps {
  contributions: IReportContributions;
  /** Las notas son internas: solo en el balance de la directiva. */
  isNoteShown: boolean;
  /** Dentro del bloque de una actividad, los títulos dicen «Aportes …». */
  isInsideActivity?: boolean;
}

/** Una lista en dinero (ya sumada en los ingresos) y otra en artículos; nada si no hay aportes. */
function ContributionTables({ contributions, isNoteShown, isInsideActivity = false }: IContributionTablesProps) {
  const { money, articles } = contributions;
  const moneyTotal = roundSoles(money.reduce((total, row) => total + row.amount, 0));
  const titlePrefix = isInsideActivity ? "Aportes en" : "En";

  return (
    <>
      {money.length > 0 && (
        <>
          <AmountTable
            title={`${titlePrefix} dinero`}
            headers={["Aportante", "Monto"]}
            rows={money.map((row) => ({
              label: contributorText(row.contributor),
              labelNode: <ContributorName contributor={row.contributor} />,
              amount: row.amount,
              note: isNoteShown ? row.note : null,
            }))}
            total={moneyTotal}
            totalLabel="Total en dinero"
          />
          <p className="text-[10.5px] text-[#4B5563]">El dinero de los aportes ya está sumado en los ingresos.</p>
        </>
      )}

      {articles.length > 0 && (
        <ArticleContributionsTable title={`${titlePrefix} artículos`} rows={articles} isNoteShown={isNoteShown} />
      )}
    </>
  );
}

interface IContributionsBlockProps {
  title: string;
  subtitle: string;
  contributions: IReportContributions;
  isNoteShown: boolean;
}

/**
 * Quiénes apoyaron, como un bloque aparte (Thony, 2026-12-09). Los aportes al evento y los de cada
 * actividad no se mezclan (Thony, 2026-12-13): cada bloque es de un solo destino.
 */
function ContributionsBlock({ title, subtitle, contributions, isNoteShown }: IContributionsBlockProps) {
  if (isEmptyContributions(contributions)) {
    return null;
  }
  return (
    <section className="report-activity space-y-3 border-t-2 border-[#002060] pt-3">
      <header className="flex items-baseline justify-between gap-4">
        <h2 className="font-heading text-[15px] font-bold text-[#111827]">{title}</h2>
        <p className="text-[11px] text-[#4B5563]">{subtitle}</p>
      </header>
      <ContributionTables contributions={contributions} isNoteShown={isNoteShown} />
    </section>
  );
}

/** La primera hoja de la directiva: una fila por actividad y el total. */
function ActivitiesSummary({ report }: { report: IProjectReport }) {
  return (
    <section className="report-block space-y-1.5">
      <h3 className="text-[10px] font-bold uppercase tracking-wider text-[#002060]">Resumen por actividad</h3>
      <table className="w-full border-collapse text-[11.5px] tabular-nums">
        <thead>
          <tr className="report-tint bg-[#EEF2F8] text-left text-[10px] uppercase tracking-wide text-[#3B4A66]">
            <th className="px-2.5 py-1.5 font-semibold">Actividad</th>
            <th className="px-2.5 py-1.5 text-right font-semibold whitespace-nowrap">Ingresos</th>
            <th className="px-2.5 py-1.5 text-right font-semibold whitespace-nowrap">Egresos</th>
            <th className="px-2.5 py-1.5 text-right font-semibold whitespace-nowrap">Ganancia</th>
          </tr>
        </thead>
        <tbody>
          {report.activities.map(({ id, name, balance }) => (
            <tr key={id} className="border-b border-[#E5E7EB]">
              <td className="px-2.5 py-1.5">{name}</td>
              <td className="px-2.5 py-1.5 text-right whitespace-nowrap">{formatSoles(balance.collected)}</td>
              <td className="px-2.5 py-1.5 text-right whitespace-nowrap">{formatSoles(balance.purchasedPrizes + balance.expenses)}</td>
              <td className="px-2.5 py-1.5 text-right font-semibold whitespace-nowrap">{signed(balance.currentProfit)}</td>
            </tr>
          ))}
          {/* El dinero de los aportes al evento en sí, sin actividad: suma al total. */}
          {report.projectContributions > 0 && (
            <tr className="border-b border-[#E5E7EB]">
              <td className="px-2.5 py-1.5">Aportes</td>
              <td className="px-2.5 py-1.5 text-right whitespace-nowrap">{formatSoles(report.projectContributions)}</td>
              <td className="px-2.5 py-1.5 text-right whitespace-nowrap">{formatSoles(0)}</td>
              <td className="px-2.5 py-1.5 text-right font-semibold whitespace-nowrap">{signed(report.projectContributions)}</td>
            </tr>
          )}
          {/* Lo comprado para el evento en sí, sin actividad: resta del total. */}
          {report.progress.projectPurchases > 0 && (
            <tr className="border-b border-[#E5E7EB]">
              <td className="px-2.5 py-1.5">Compras del proyecto</td>
              <td className="px-2.5 py-1.5 text-right whitespace-nowrap">{formatSoles(0)}</td>
              <td className="px-2.5 py-1.5 text-right whitespace-nowrap">{formatSoles(report.progress.projectPurchases)}</td>
              <td className="px-2.5 py-1.5 text-right font-semibold whitespace-nowrap">{signed(-report.progress.projectPurchases)}</td>
            </tr>
          )}
        </tbody>
        <tfoot>
          <tr className="font-bold">
            <td className="px-2.5 pt-2">Total</td>
            <td className="px-2.5 pt-2 text-right whitespace-nowrap">{formatSoles(report.progress.collected)}</td>
            <td className="px-2.5 pt-2 text-right whitespace-nowrap">{formatSoles(spentOf(report.progress))}</td>
            <td className="px-2.5 pt-2 text-right whitespace-nowrap">{signed(report.progress.currentProfit)}</td>
          </tr>
        </tfoot>
      </table>
    </section>
  );
}

function BoardBody({ report }: { report: IProjectReport }) {
  const { progress } = report;
  return (
    <>
      <KpiStrip
        kpis={[
          { label: "Ingresos", value: progress.collected },
          { label: "Egresos", value: spentOf(progress) },
          { label: "Ganancia", value: progress.currentProfit, isResult: true },
        ]}
      />
      {report.activities.length > 0 && <ActivitiesSummary report={report} />}
      {report.activities.map((activity) => (
        <ActivityBlock
          key={activity.id}
          activity={activity}
          contributions={contributionsOfActivity(report.contributions, activity.id)}
        />
      ))}
      <ContributionsBlock
        title="Aportes"
        subtitle={EVENT_CONTRIBUTIONS_SUBTITLE}
        contributions={eventContributionsOf(report)}
        isNoteShown
      />
    </>
  );
}

function PublicBody({ report }: { report: IProjectReport }) {
  const { accounts } = report;
  return (
    <>
      <KpiStrip
        kpis={[
          { label: "Recaudado", value: accounts.collected },
          { label: "Gastado", value: accounts.spent },
          { label: "Saldo", value: accounts.remaining, isResult: true },
        ]}
      />
      <AmountTable title="Ingresos" rows={accounts.incomes} total={accounts.collected} totalLabel="Total ingresos" />
      <AmountTable title="Egresos" rows={accounts.expenses} total={accounts.spent} totalLabel="Total egresos" />
      <ResultRow label="Saldo" value={accounts.remaining} />
      {/* Primero los del evento y después un bloque por actividad, cada uno con lo suyo. */}
      <ContributionsBlock
        title="Aportes"
        subtitle={EVENT_CONTRIBUTIONS_SUBTITLE}
        contributions={eventContributionsOf(report)}
        isNoteShown={false}
      />
      {report.activities.map((activity) => (
        <ContributionsBlock
          key={activity.id}
          title={`Aportes a ${activity.name}`}
          subtitle={`${activityTypeLabels[activity.type]}, ${formatLongDate(activity.eventDate)}`}
          contributions={contributionsOfActivity(report.contributions, activity.id)}
          isNoteShown={false}
        />
      ))}
    </>
  );
}

interface IProjectReportSheetProps {
  report: IProjectReport;
  audience: TReportAudience;
}

/**
 * El balance de un evento o proyecto en una hoja A4 vertical (Thony, 2026-12-09): la franja con
 * el logo, las tres cifras y el detalle según para quién es. Sin firmas por ahora.
 */
export default function ProjectReportSheet({ report, audience }: IProjectReportSheetProps) {
  const { project } = report;
  const dates = project.endDate
    ? `${formatLongDate(project.startDate)} al ${formatLongDate(project.endDate)}`
    : formatLongDate(project.startDate);

  return (
    <article className="report-sheet mx-auto w-full max-w-[210mm] space-y-5 bg-white p-[14mm] text-[#111827] shadow-sm print:max-w-none print:p-0 print:shadow-none">
      <header className={cn("report-tint flex items-center gap-4 rounded-sm px-5 py-4", BRAND_CLASS)}>
        <img src="/logo.png" alt="" className="size-14 shrink-0 rounded-full bg-white p-1" />
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-white/75">{ORGANIZATION_NAME}</p>
          <h1 className="font-heading text-[20px] leading-tight font-bold">Balance de {project.name}</h1>
          <p className="text-[11px] text-white/80">
            {projectTypeLabels[project.type]}, {dates}
          </p>
        </div>
        <div className="shrink-0 text-right text-[10.5px] text-white/80">
          <p className="font-semibold text-white">{reportAudienceLabels[audience]}</p>
          <p>Emitido el {formatLongDate(new Date())}</p>
        </div>
      </header>

      <p className="text-[10.5px] text-[#4B5563]">
        {`Distrito de ${ADMINISTRATIVE_LOCATION.district}, provincia de ${ADMINISTRATIVE_LOCATION.province}, ${ADMINISTRATIVE_LOCATION.department}. `}
        {audience === EReportAudience.PUBLIC
          ? "Montos por concepto. Al final, quienes apoyaron con dinero o artículos: al evento y a cada actividad."
          : "Montos en soles, con lo cobrado a la fecha de emisión."}
      </p>

      {audience === EReportAudience.PUBLIC ? <PublicBody report={report} /> : <BoardBody report={report} />}

      <ReportFooter>{`${ORGANIZATION_NAME}, balance de ${project.name}.`}</ReportFooter>
    </article>
  );
}

function ReportFooter({ children }: { children: ReactNode }) {
  return <footer className="border-t border-[#E5E7EB] pt-2 text-[9.5px] text-[#6B7280]">{children}</footer>;
}
