import { Button } from "@juveco/ui/components/button";
import { Skeleton } from "@juveco/ui/components/skeleton";
import {
  EReportAudience,
  type TReportAudience,
  reportAudienceLabels,
} from "@juveco/shared/project-report";
import { createFileRoute } from "@tanstack/react-router";
import { ChevronLeft, Printer } from "lucide-react";
import { useEffect } from "react";

import Loadable from "@/common/components/loadable";
import ProjectReportSheet from "@/modules/projects/components/project-report-sheet";
import { useGetProjectReport } from "@/modules/projects/hooks/use-get-project-report";

interface IReportSearch {
  para: TReportAudience;
}

export const Route = createFileRoute("/_app/proyectos/$projectId_/balance")({
  validateSearch: (search: Record<string, unknown>): IReportSearch => ({
    para: search.para === EReportAudience.PUBLIC ? EReportAudience.PUBLIC : EReportAudience.BOARD,
  }),
  component: ProjectReportPage,
});

/*
  A4 vertical. Los bloques y las filas no se cortan entre hojas; cada actividad de la directiva
  sigue donde haya espacio. Los fondos de la franja y los encabezados se imprimen con su color
  (sin `print-color-adjust` el navegador los quita). La barra de arriba no se imprime.
  El número de hoja va abajo a la derecha, en el margen de la hoja (Chrome 131+): se imprime con
  «Encabezados y pies de página» desmarcado, sin la URL ni la fecha del navegador.
*/
const PRINT_CSS = `
@page {
  size: A4 portrait;
  margin: 14mm;
  @bottom-right {
    content: "Página " counter(page) " de " counter(pages);
    font-family: system-ui, sans-serif;
    font-size: 9pt;
    color: #6b7280;
  }
}
@media print {
  html, body { background: #fff !important; }
  .report-tint { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .report-block, .report-sheet tr { break-inside: avoid; }
  .report-activity > header { break-after: avoid; }
}
`;

/**
 * El balance de un evento o proyecto listo para imprimir (Thony, 2026-12-09). «Imprimir o guardar
 * PDF» abre la impresión del navegador: ahí se elige la impresora o «Guardar como PDF».
 */
function ProjectReportPage() {
  const { projectId } = Route.useParams();
  const { para: audience } = Route.useSearch();
  const navigate = Route.useNavigate();
  const GetReport = useGetProjectReport();
  const { report } = GetReport;

  useEffect(() => {
    const controller = new AbortController();
    GetReport.handler(projectId, controller.signal);
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  /* El nombre sugerido del PDF sale del título de la pestaña. */
  useEffect(() => {
    if (!report) {
      return;
    }
    const previous = document.title;
    document.title = `Balance ${report.project.name} - ${reportAudienceLabels[audience]}`;
    return () => {
      document.title = previous;
    };
  }, [report, audience]);

  return (
    <div className="min-h-svh bg-page print:bg-white">
      <style>{PRINT_CSS}</style>

      <div className="sticky top-0 z-10 flex flex-wrap items-center gap-3 border-b border-border bg-card px-4 py-3 print:hidden">
        <Button
          type="button"
          variant="outline"
          onClick={() => navigate({ to: "/proyectos/$projectId", params: { projectId } })}
        >
          <ChevronLeft />
          Proyecto
        </Button>
        <div className="min-w-0 flex-1">
          <h1 className="font-heading text-lg font-semibold text-foreground">Balance</h1>
          <p className="truncate text-sm text-muted-foreground">
            {report ? `${report.project.name}: ${reportAudienceLabels[audience]}` : reportAudienceLabels[audience]}
          </p>
        </div>
        <Button type="button" disabled={!report} onClick={() => window.print()}>
          <Printer />
          Imprimir o guardar PDF
        </Button>
      </div>

      <Loadable isLoading={!report} skeleton={<ReportSkeleton />}>
        {report && (
          <div className="p-4 print:p-0">
            <ProjectReportSheet report={report} audience={audience} />
          </div>
        )}
      </Loadable>
    </div>
  );
}

/* La forma de la hoja: franja, tres cifras y dos tablas. */
function ReportSkeleton() {
  return (
    <div className="p-4">
      <div className="mx-auto max-w-[210mm] space-y-5 rounded-sm bg-white p-[14mm] shadow-sm">
        <Skeleton className="h-20 w-full" />
        <div className="grid grid-cols-3 gap-3">
          {[0, 1, 2].map((index) => (
            <Skeleton key={index} className="h-16" />
          ))}
        </div>
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-32 w-full" />
      </div>
    </div>
  );
}
