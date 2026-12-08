import { Badge } from "@juveco/ui/components/badge";
import { ECensusSubmissionStatus, censusSubmissionStatusLabels } from "@juveco/shared/census-submissions";

type TBadgeColor = "yellow" | "primary" | "success" | "neutral";

/* Pendiente resalta; en revisión (esperando a la familia), en el color de marca; lo ya revisado queda tranquilo. */
const STATUS_COLOR: Record<ECensusSubmissionStatus, TBadgeColor> = {
  [ECensusSubmissionStatus.PENDING]: "yellow",
  [ECensusSubmissionStatus.IN_REVIEW]: "primary",
  [ECensusSubmissionStatus.APPROVED]: "success",
  [ECensusSubmissionStatus.REJECTED]: "neutral",
};

/** El estado de una solicitud del formulario público. */
export default function SubmissionStatusBadge({ status }: { status: ECensusSubmissionStatus }) {
  return <Badge color={STATUS_COLOR[status]}>{censusSubmissionStatusLabels[status]}</Badge>;
}
