import type { IProjectReport } from "@juveco/shared/project-report";

import { useRequest } from "@/common/hooks/use-request";
import { getProjectReportRequest } from "@/modules/projects/services/project.service";

/** El balance de un proyecto para imprimir o guardar en PDF. */
export const useGetProjectReport = () => {
  const request = useRequest<IProjectReport>();

  const handler = (id: string, signal?: AbortSignal) =>
    request.handleRequest(() => getProjectReportRequest(id, signal));

  return { report: request.data, loading: request.loading, handler };
};
