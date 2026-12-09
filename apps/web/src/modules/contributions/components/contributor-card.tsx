import { cn } from "@juveco/ui/lib/utils";
import type { IContributionResource } from "@juveco/shared/contributions";
import { formatSoles } from "@juveco/shared/money";
import { shortName } from "@juveco/shared/people";
import { ChevronDown, UserRound } from "lucide-react";

import RowActions, { type IRowAction } from "@/common/components/row-actions";
import { formatShortDate } from "@/common/utils/format-date";
import {
  type IContributorGroup,
  givenText,
  lineAmountText,
  lineWhatText,
  titleOf,
} from "@/modules/contributions/utils/contributor-groups";

import ContributionStatusBadge from "./contribution-status-badge";
import { organizationIconOf } from "./user-organizations-section";

interface IContributorCardProps {
  group: IContributorGroup;
  isOpen: boolean;
  onToggle: () => void;
  groupActions: IRowAction[] | null;
  buildContributionActions: ((contribution: IContributionResource) => IRowAction[]) | null;
}

/**
 * Un aportante en celular: quién es, lo que dio y sus oficios pendientes. Al tocarlo se ven sus
 * aportes uno por uno. En escritorio va la tabla.
 */
export default function ContributorCard({
  group,
  isOpen,
  onToggle,
  groupActions,
  buildContributionActions,
}: IContributorCardProps) {
  const Icon = group.organization ? organizationIconOf(group.organization) : UserRound;
  const hasGiven = group.money > 0 || group.articles.length > 0;

  return (
    <article className="overflow-hidden rounded-sm border border-border bg-card text-sm">
      <div className="flex items-center gap-2 px-3 py-2">
        <button
          type="button"
          aria-expanded={isOpen}
          onClick={onToggle}
          className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left outline-none focus-visible:ring-4 focus-visible:ring-ring/30"
        >
          <Icon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
          <span className="min-w-0 flex-1">
            <span className="block truncate font-heading font-semibold text-foreground">{titleOf(group)}</span>
            {group.organization && (
              <span className="block truncate text-xs text-muted-foreground">A cargo de {group.personName}</span>
            )}
          </span>
          <ChevronDown
            aria-hidden
            className={cn("size-4 shrink-0 text-muted-foreground transition-transform", isOpen && "rotate-180")}
          />
        </button>
        {groupActions && <RowActions actions={groupActions} isBordered />}
      </div>

      <dl className="grid grid-cols-[max-content_minmax(0,1fr)] gap-x-3 gap-y-0.5 border-t border-border px-3 py-2">
        {group.money > 0 && (
          <>
            <dt className="text-muted-foreground">Dinero:</dt>
            <dd className="font-semibold tabular-nums">{formatSoles(group.money)}</dd>
          </>
        )}
        {group.articles.map((article) => (
          <div key={article.id} className="contents">
            <dt className="text-muted-foreground">{article.name}:</dt>
            <dd className="font-semibold tabular-nums">{givenText(article)}</dd>
          </div>
        ))}
        {!hasGiven && (
          <>
            <dt className="text-muted-foreground">Recibido:</dt>
            <dd>Todavía nada</dd>
          </>
        )}
        {group.pendingStatuses.length > 0 && (
          <>
            <dt className="text-muted-foreground">Oficios:</dt>
            <dd className="flex flex-wrap gap-1">
              {group.pendingStatuses.map((status, index) => (
                <ContributionStatusBadge key={`${status}-${index}`} status={status} />
              ))}
            </dd>
          </>
        )}
      </dl>

      {isOpen && (
        <ul className="divide-y divide-border border-t border-border bg-muted/30">
          {group.contributions.map((contribution) => (
            <ContributionItem
              key={contribution.id}
              contribution={contribution}
              actions={buildContributionActions?.(contribution) ?? null}
            />
          ))}
        </ul>
      )}
    </article>
  );
}

interface IContributionItemProps {
  contribution: IContributionResource;
  actions: IRowAction[] | null;
}

/** Un aporte del aportante, en etiqueta y valor; cada cosa que llegó en su propia fila. */
function ContributionItem({ contribution, actions }: IContributionItemProps) {
  return (
    <li className="flex items-start gap-2 px-3 py-2">
      <dl className="grid min-w-0 flex-1 grid-cols-[max-content_minmax(0,1fr)] gap-x-3 gap-y-0.5">
        <dt className="text-muted-foreground">Para:</dt>
        <dd>{contribution.activity?.name ?? "El proyecto en general"}</dd>
        <dt className="text-muted-foreground">Oficio:</dt>
        <dd>
          {contribution.hasLetter ? <ContributionStatusBadge status={contribution.status} /> : "Sin oficio"}
        </dd>
        {contribution.follower && (
          <>
            <dt className="text-muted-foreground">Seguimiento:</dt>
            <dd>{shortName(contribution.follower)}</dd>
          </>
        )}
        {contribution.lines.map((line) => (
          <div key={line.id} className="contents">
            <dt className="text-muted-foreground">{lineWhatText(line)}:</dt>
            <dd>
              <span className="font-semibold tabular-nums">{lineAmountText(line)}</span>
              <span className="block text-xs text-muted-foreground">
                {formatShortDate(line.receivedOn)}, recibió {shortName(line.receivedBy)}
              </span>
            </dd>
          </div>
        ))}
        {contribution.note && (
          <>
            <dt className="text-muted-foreground">Nota:</dt>
            <dd className="wrap-break-word">{contribution.note}</dd>
          </>
        )}
      </dl>
      {actions && <RowActions actions={actions} isBordered />}
    </li>
  );
}
