import { Button } from "@juveco/ui/components/button";
import { Skeleton } from "@juveco/ui/components/skeleton";
import type { IContributionResource } from "@juveco/shared/contributions";
import { formatSoles } from "@juveco/shared/money";
import { fullName } from "@juveco/shared/people";
import { HandHeart, Pencil, Plus, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";

import ConfirmModal from "@/common/components/confirm-modal";
import EmptyState from "@/common/components/empty-state";
import Loadable from "@/common/components/loadable";
import type { IRowAction } from "@/common/components/row-actions";
import { useBoolean } from "@/common/hooks/use-boolean";
import { useDeleteContribution } from "@/modules/contributions/hooks/use-delete-contribution";
import { useListArticles } from "@/modules/contributions/hooks/use-list-articles";
import { useListContributions } from "@/modules/contributions/hooks/use-list-contributions";
import { useListOrganizations } from "@/modules/contributions/hooks/use-list-organizations";
import type { IContributorIds } from "@/modules/contributions/utils/contribution-form";
import {
  type IContributorGroup,
  groupByContributor,
  titleOf,
} from "@/modules/contributions/utils/contributor-groups";
import { useListUsers } from "@/modules/users/hooks/use-list-users";

import ContributionFormModal from "./contribution-form-modal";
import ContributionsTable from "./contributions-table";
import ContributorCard from "./contributor-card";

const SKELETON_ROWS = 4;

interface IContributionsSectionProps {
  projectId: string;
  activities: { id: string; name: string }[];
  isClosed: boolean;
  currentUserId: string;
  /** El balance del proyecto cambia con el dinero recibido: la página lo vuelve a pedir. */
  onChanged: () => void;
}

/* El aportante de la fila, para abrir un aporte nuevo ya con él elegido. */
const contributorIdsOf = (group: IContributorGroup): IContributorIds =>
  group.organization
    ? { userId: "", organizationId: group.organization.id }
    : { userId: group.personId, organizationId: "" };

/**
 * Aportes del proyecto (acordado 2026-12-09): una fila por aportante con todo lo que dio sumado,
 * con oficio o sin él. Al desplegarla se ven sus aportes uno por uno. En escritorio va una tabla
 * desplegable; en celular, cards.
 */
export default function ContributionsSection({
  projectId,
  activities,
  isClosed,
  currentUserId,
  onChanged,
}: IContributionsSectionProps) {
  const ListContributions = useListContributions();
  const ListArticles = useListArticles();
  const ListOrganizations = useListOrganizations();
  const ListUsers = useListUsers();
  const DeleteContribution = useDeleteContribution();
  const showForm = useBoolean();
  const [editTarget, setEditTarget] = useState<IContributionResource | undefined>();
  const [contributorTarget, setContributorTarget] = useState<IContributorIds | undefined>();
  const [deleteTarget, setDeleteTarget] = useState<IContributionResource | null>(null);
  const [openKeys, setOpenKeys] = useState<ReadonlySet<string>>(new Set());

  useEffect(() => {
    const controller = new AbortController();
    ListContributions.handler(projectId, controller.signal);
    ListArticles.handler(controller.signal);
    ListOrganizations.handler(controller.signal);
    ListUsers.handler(controller.signal);
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  const contributions = ListContributions.contributions;
  const groups = groupByContributor(contributions ?? []);
  const totalMoney = groups.reduce((total, group) => total + group.money, 0);
  const pendingCount = groups.reduce((total, group) => total + group.pendingStatuses.length, 0);

  const openCreate = (contributor?: IContributorIds) => {
    setEditTarget(undefined);
    setContributorTarget(contributor);
    showForm.on();
  };

  const openEdit = (contribution: IContributionResource) => {
    setEditTarget(contribution);
    setContributorTarget(undefined);
    showForm.on();
  };

  const toggleGroup = (key: string) =>
    setOpenKeys((previous) => {
      const next = new Set(previous);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });

  /* Lo frecuente directo: agregar otro aporte del mismo aportante. Editar y eliminar, en ⋯. */
  const buildGroupActions = (group: IContributorGroup): IRowAction[] => [
    {
      icon: Plus,
      label: `Nuevo aporte de ${titleOf(group)}`,
      inline: true,
      onClick: () => openCreate(contributorIdsOf(group)),
    },
  ];

  const buildContributionActions = (contribution: IContributionResource): IRowAction[] => [
    { icon: Pencil, label: "Editar", onClick: () => openEdit(contribution) },
    { icon: Trash2, label: "Eliminar", variant: "destructive", onClick: () => setDeleteTarget(contribution) },
  ];

  const handleSaved = (saved: IContributionResource) => {
    ListContributions.onUpsert(saved);
    onChanged();
  };

  const confirmDelete = async () => {
    if (!deleteTarget) {
      return;
    }
    const deleted = await DeleteContribution.handler(deleteTarget);
    if (deleted) {
      ListContributions.onRemove(deleted.id);
      onChanged();
    }
    setDeleteTarget(null);
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Lo justo de un vistazo, en una línea baja (KPIs compactos). */}
        <dl className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
          <div className="flex gap-1.5">
            <dt className="text-muted-foreground">Dinero recibido:</dt>
            <dd className="font-semibold tabular-nums">{formatSoles(totalMoney)}</dd>
          </div>
          <div className="flex gap-1.5">
            <dt className="text-muted-foreground">Aportantes:</dt>
            <dd className="font-semibold tabular-nums">{groups.length}</dd>
          </div>
          <div className="flex gap-1.5">
            <dt className="text-muted-foreground">Oficios pendientes:</dt>
            <dd className="font-semibold tabular-nums">{pendingCount}</dd>
          </div>
        </dl>
        {!isClosed && (
          <Button type="button" variant="outline" onClick={() => openCreate()}>
            <Plus />
            Nuevo aporte
          </Button>
        )}
      </div>

      <Loadable isLoading={contributions === null} skeleton={<ContributionsSkeleton />}>
        {groups.length === 0 ? (
          <EmptyState
            icon={HandHeart}
            title="Todavía no hay aportes"
            description="Anota los oficios que entregues y lo que llegue, con oficio o sin él."
          />
        ) : (
          <>
            <ContributionsTable
              groups={groups}
              openKeys={openKeys}
              onToggle={toggleGroup}
              buildGroupActions={isClosed ? null : buildGroupActions}
              buildContributionActions={isClosed ? null : buildContributionActions}
            />
            <div className="space-y-2 md:hidden">
              {groups.map((group) => (
                <ContributorCard
                  key={group.key}
                  group={group}
                  isOpen={openKeys.has(group.key)}
                  onToggle={() => toggleGroup(group.key)}
                  groupActions={isClosed ? null : buildGroupActions(group)}
                  buildContributionActions={isClosed ? null : buildContributionActions}
                />
              ))}
            </div>
          </>
        )}
      </Loadable>

      <ContributionFormModal
        open={showForm.active}
        projectId={projectId}
        activities={activities}
        contribution={editTarget}
        contributor={contributorTarget}
        users={ListUsers.users}
        organizations={ListOrganizations.organizations}
        articles={ListArticles.articles}
        currentUserId={currentUserId}
        onUserCreated={ListUsers.onUpsert}
        onOrganizationSaved={ListOrganizations.onUpsert}
        onArticleSaved={ListArticles.onUpsert}
        onSaved={handleSaved}
        onClose={showForm.off}
      />

      <ConfirmModal
        open={deleteTarget !== null}
        title="¿Eliminar aporte?"
        description={
          deleteTarget
            ? `Se eliminará el aporte de ${deleteTarget.organization?.name ?? fullName(deleteTarget.person)} con todo lo que llegó en él.`
            : ""
        }
        confirmLabel="Eliminar"
        variant="destructive"
        loading={DeleteContribution.loading}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </section>
  );
}

/* Con la forma de la tabla: encabezado gris y filas de aportantes. */
function ContributionsSkeleton() {
  return (
    <div className="overflow-hidden rounded-sm border border-border bg-card">
      <div className="h-10 border-b border-border bg-muted" />
      {Array.from({ length: SKELETON_ROWS }, (_, index) => (
        <div key={index} className="flex items-center gap-4 border-b border-border px-3 py-3 last:border-b-0">
          <Skeleton className="size-8 rounded-md" />
          <Skeleton className="h-4 w-40 rounded-md" />
          <Skeleton className="ml-auto h-4 w-20 rounded-md" />
          <Skeleton className="h-4 w-28 rounded-md" />
        </div>
      ))}
    </div>
  );
}
