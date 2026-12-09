import { Badge } from "@juveco/ui/components/badge";
import { EContributionStatus, type TContributionStatus, contributionStatusLabels } from "@juveco/shared/contributions";

/* El color dice qué tan cerca está el oficio de llegar; el texto siempre acompaña. */
const STATUS_COLOR: Record<TContributionStatus, "neutral" | "yellow" | "orange" | "success" | "destructive"> = {
  [EContributionStatus.TO_DELIVER]: "neutral",
  [EContributionStatus.DELIVERED]: "yellow",
  [EContributionStatus.COMMITTED]: "orange",
  [EContributionStatus.RECEIVED]: "success",
  [EContributionStatus.DECLINED]: "destructive",
};

export default function ContributionStatusBadge({ status }: { status: TContributionStatus }) {
  return (
    <Badge color={STATUS_COLOR[status]} variant="soft">
      {contributionStatusLabels[status]}
    </Badge>
  );
}
