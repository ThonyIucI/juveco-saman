import { Badge } from "@juveco/ui/components/badge";
import { EFollowUpStatus, followUpStatusOf } from "@juveco/shared/census-events";
import type { IDwellingResource } from "@juveco/shared/dwellings";

type TBadgeColor = "neutral" | "primary" | "success";

/* En la lista toda vivienda ya está aprobada: sin envío, se dice «Aprobada» (Thony, 2026-12-13). */
const FOLLOW_UP_BADGE: Record<EFollowUpStatus, { label: string; color: TBadgeColor }> = {
  [EFollowUpStatus.NOT_SENT]: { label: "Aprobada", color: "neutral" },
  [EFollowUpStatus.SENT]: { label: "Enviada", color: "primary" },
  [EFollowUpStatus.ATTENDED]: { label: "Atendida", color: "success" },
};

interface IFollowUpStatusBadgeProps {
  dwelling: IDwellingResource;
}

/** Dónde va la vivienda con la municipalidad, sacado de su historia: aprobada, enviada o atendida. */
export default function FollowUpStatusBadge({ dwelling }: IFollowUpStatusBadgeProps) {
  const { label, color } = FOLLOW_UP_BADGE[followUpStatusOf(dwelling.history)];
  return <Badge color={color}>{label}</Badge>;
}
