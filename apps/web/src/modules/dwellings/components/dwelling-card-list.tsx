import { Badge } from "@juveco/ui/components/badge";
import { Skeleton } from "@juveco/ui/components/skeleton";
import type { IDwellingResource } from "@juveco/shared/dwellings";

import CompletenessRing from "@/common/components/completeness-ring";
import NeighborhoodBadge from "@/common/components/neighborhood-badge";
import RowActions, { type IRowAction } from "@/common/components/row-actions";
import { FADE_IN_CLASS } from "@/common/constants/motion";
import { DwellingResponsibleAvatar } from "@/modules/census/components/census-history";
import { familyCountLabel, headNamesLabel, memberCountLabel } from "@/modules/dwellings/utils/dwellings";

import DwellingStatusBadge from "./dwelling-status-badge";
import FollowUpStatusBadge from "./follow-up-status-badge";

const SKELETON_COUNT = 4;

interface IDwellingCardListProps {
  dwellings: IDwellingResource[];
  isLoading: boolean;
  buildActions: (dwelling: IDwellingResource) => IRowAction[];
  onOpen: (dwelling: IDwellingResource) => void;
}

/**
 * Cards de las viviendas en celular (Thony, 2026-11-30): header gris con el código y su barrio
 * al lado, debajo los jefes, y las acciones; en el cuerpo, las personas (y las familias en un
 * badge si son más de una) a la izquierda y el estado a la derecha. En escritorio va la tabla.
 */
export default function DwellingCardList({ dwellings, isLoading, buildActions, onOpen }: IDwellingCardListProps) {
  if (isLoading) {
    return (
      <div className="space-y-3 md:hidden">
        {Array.from({ length: SKELETON_COUNT }, (_, index) => (
          <div key={index} className="overflow-hidden rounded-sm border border-border bg-card">
            <div className="space-y-2 border-b border-border bg-muted p-3">
              <div className="flex items-center gap-2">
                <Skeleton className="h-6 w-20 rounded-md" />
                <Skeleton className="h-5 w-24 rounded-full" />
              </div>
              <Skeleton className="h-5 w-48 rounded-md" />
            </div>
            <div className="flex justify-between gap-2 p-3">
              <Skeleton className="h-5 w-24 rounded-md" />
              <Skeleton className="h-6 w-20 rounded-md" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className={`space-y-3 md:hidden ${FADE_IN_CLASS}`}>
      {dwellings.map((dwelling) => (
        <article
          key={dwelling.id}
          role="button"
          tabIndex={0}
          aria-label={`Ver la vivienda ${dwelling.code}`}
          onClick={() => onOpen(dwelling)}
          onKeyDown={(event) => {
            if (event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) {
              event.preventDefault();
              onOpen(dwelling);
            }
          }}
          className="cursor-pointer overflow-hidden rounded-sm border border-border bg-card transition-colors outline-none hover:border-primary/40 focus-visible:ring-4 focus-visible:ring-ring/30"
        >
          <div className="flex items-start gap-2 border-b border-border bg-muted p-3">
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-lg font-semibold text-primary tabular-nums">{dwelling.code}</span>
                <NeighborhoodBadge neighborhood={dwelling.neighborhood} hasIcon={false} />
              </div>
              <p className="line-clamp-2 font-heading text-base font-semibold wrap-anywhere text-foreground">
                {headNamesLabel(dwelling)}
              </p>
            </div>
            <RowActions actions={buildActions(dwelling)} isBordered />
          </div>

          <div className="flex items-center justify-between gap-2 p-3">
            <div className="flex items-center gap-2">
              {/* Quién se responsabiliza (Thony, 2026-12-13); tocarlo muestra el nombre sin abrir la vivienda. */}
              <DwellingResponsibleAvatar dwelling={dwelling} />
              <span className="text-sm text-muted-foreground">{memberCountLabel(dwelling.memberCount)}</span>
              {/* Las familias solo se dicen cuando hay más de una. */}
              {dwelling.familyCount > 1 && <Badge color="primary">{familyCountLabel(dwelling.familyCount)}</Badge>}
            </div>
            <div className="flex items-center gap-2">
              <DwellingStatusBadge status={dwelling.status} />
              <FollowUpStatusBadge dwelling={dwelling} />
              {/* El avance de la ficha (Thony, 2026-12-13); tocarlo dice qué falta sin abrir la vivienda. */}
              <CompletenessRing completeness={dwelling.completeness} subject={`Vivienda ${dwelling.code}`} />
            </div>
          </div>
        </article>
      ))}
    </div>
  );
}
