import { cn } from "@juveco/ui/lib/utils";
import type { IContributionResource } from "@juveco/shared/contributions";
import { formatSoles } from "@juveco/shared/money";
import { fullName, shortName } from "@juveco/shared/people";
import { ChevronDown, UserRound } from "lucide-react";

import PersonAvatarHint from "@/common/components/person-avatar-hint";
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
    /* `font-normal`: el body va en 500; acá los valores van en 400 y el nombre en 500. */
    <article className="overflow-hidden rounded-sm border border-border bg-card text-sm font-normal">
      <div className="flex items-center gap-2 px-3 py-2">
        <button
          type="button"
          aria-expanded={isOpen}
          onClick={onToggle}
          className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left outline-none focus-visible:ring-4 focus-visible:ring-ring/30"
        >
          <Icon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
          <span className="min-w-0 flex-1">
            <span className="block truncate font-medium text-foreground">{titleOf(group)}</span>
            {group.organization && (
              <span className="block truncate text-xs text-muted-foreground">de {group.personName}</span>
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
            <dd className="tabular-nums">{formatSoles(group.money)}</dd>
          </>
        )}
        {group.articles.map((article) => (
          <div key={article.id} className="contents">
            <dt className="text-muted-foreground">{article.name}:</dt>
            <dd className="tabular-nums">{givenText(article)}</dd>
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

/**
 * Un aporte del aportante. Cada cosa que llegó en una fila: qué y cuánto, la fecha chica y las
 * iniciales de quien la recibió (el nombre al tocarlas), sin escribirlo todo (Thony, 2026-12-09).
 * Oficio, seguimiento y nota solo si hay.
 */
function ContributionItem({ contribution, actions }: IContributionItemProps) {
  const hasDetails = contribution.hasLetter || contribution.follower !== null || Boolean(contribution.note);
  return (
    <li className="flex items-start gap-2 px-3 py-2">
      <div className="min-w-0 flex-1 space-y-1.5">
        {contribution.lines.length === 0 ? (
          <p className="text-muted-foreground">Todavía no llega nada</p>
        ) : (
          <ul className="space-y-1">
            {contribution.lines.map((line) => (
              <li key={line.id} className="flex items-center gap-2">
                <p className="min-w-0 flex-1 truncate">
                  <span className="text-muted-foreground">{lineWhatText(line)}:</span>{" "}
                  <span className="tabular-nums">{lineAmountText(line)}</span>
                </p>
                <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                  {formatShortDate(line.receivedOn)}
                </span>
                <PersonAvatarHint name={fullName(line.receivedBy)} />
              </li>
            ))}
          </ul>
        )}

        {hasDetails && (
          <dl className="grid grid-cols-[max-content_minmax(0,1fr)] gap-x-3 gap-y-0.5 text-xs">
            {contribution.hasLetter && (
              <>
                <dt className="text-muted-foreground">Oficio:</dt>
                <dd>
                  <ContributionStatusBadge status={contribution.status} />
                </dd>
              </>
            )}
            {contribution.follower && (
              <>
                <dt className="text-muted-foreground">Seguimiento:</dt>
                <dd>{shortName(contribution.follower)}</dd>
              </>
            )}
            {contribution.note && (
              <>
                <dt className="text-muted-foreground">Nota:</dt>
                <dd className="wrap-break-word">{contribution.note}</dd>
              </>
            )}
          </dl>
        )}
      </div>
      {actions && <RowActions actions={actions} isBordered />}
    </li>
  );
}
