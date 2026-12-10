import { Button } from "@juveco/ui/components/button";
import { Skeleton } from "@juveco/ui/components/skeleton";
import type { IContributionResource } from "@juveco/shared/contributions";
import { fullName } from "@juveco/shared/people";
import { HandHeart, Pencil, Plus, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";

import ConfirmModal from "@/common/components/confirm-modal";
import { DetailSection } from "@/common/components/detail-section";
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
  /** Sin actividad: los aportes del proyecto en general. Con ella: los de esa actividad, en su resumen. */
  activityId?: string | null;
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
 *
 * Cada aporte es de quien lo recibe (Thony, 2026-12-09): lo dado para una actividad se anota y se
 * ve solo en el resumen de esa actividad; en el proyecto, solo lo del proyecto en general.
 */
export default function ContributionsSection({
  projectId,
  activityId = null,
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
    ListContributions.handler(projectId, activityId, controller.signal);
    ListArticles.handler(controller.signal);
    ListOrganizations.handler(controller.signal);
    ListUsers.handler(controller.signal);
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, activityId]);

  const contributions = ListContributions.contributions;
  const groups = groupByContributor(contributions ?? []);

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

  const emptyState = activityId ? (
    <p className="py-1 text-sm text-muted-foreground">Todavía no hay aportes para esta actividad.</p>
  ) : (
    <EmptyState
      icon={HandHeart}
      title="Todavía no hay aportes"
      description="Anota los oficios que entregues y lo que llegue, con oficio o sin él."
    />
  );

  const content = (
      <Loadable isLoading={contributions === null} skeleton={<ContributionsSkeleton />}>
        {groups.length === 0 ? (
          emptyState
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
  );

  const modals = (
    <>
      <ContributionFormModal
        open={showForm.active}
        projectId={projectId}
        activityId={activityId}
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
    </>
  );

  /* En el resumen de la actividad, un bloque más como Compras, con su «Agregar». */
  if (activityId) {
    return (
      <>
        <DetailSection
          title="Aportes"
          isBordered
          action={
            isClosed ? undefined : (
              <Button type="button" size="sm" variant="outline" onClick={() => openCreate()}>
                <Plus />
                Agregar
              </Button>
            )
          }
        >
          {content}
        </DetailSection>
        {modals}
      </>
    );
  }

  return (
    <section className="space-y-4">
      {/*
        Sin KPIs propios: el resumen de aportes ya va en la card de arriba del proyecto (Thony,
        2026-12-09). «Nuevo aporte» en secondary: con borde se leía al mismo nivel que los tabs.
      */}
      {!isClosed && (
        <div className="flex justify-end">
          <Button type="button" variant="secondary" onClick={() => openCreate()}>
            <Plus />
            Nuevo aporte
          </Button>
        </div>
      )}
      {content}
      {modals}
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
