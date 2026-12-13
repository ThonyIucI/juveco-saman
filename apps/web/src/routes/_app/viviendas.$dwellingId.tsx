import { IconButton } from "@juveco/ui/components/icon-button";
import { Skeleton } from "@juveco/ui/components/skeleton";
import {
  DWELLING_COORDINATE_DECIMALS,
  type IDwellingDetailResource,
  floorMaterialText,
  mapsUrlOf,
  ownershipText,
  roofMaterialText,
  wallMaterialText,
  waterSourceText,
} from "@juveco/shared/dwellings";
import { type IFamilyMemberResource, type IFamilyResource, NEW_FAMILY, familyNameOf } from "@juveco/shared/families";
import { fullName } from "@juveco/shared/people";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { BrickWall, Droplet, House, KeyRound, Layers, Map as MapIcon, MapPin, Pencil, Share2, Signpost, UserCheck, Zap } from "lucide-react";
import { useEffect, useState } from "react";

import ConfirmModal from "@/common/components/confirm-modal";
import { DataRow, MissingValue, SectionTitle } from "@/common/components/flat-section";
import Loadable from "@/common/components/loadable";
import NeighborhoodBadge from "@/common/components/neighborhood-badge";
import PageBox from "@/common/components/page-box";
import PageContainer from "@/common/components/page-container";
import PageHeader from "@/common/components/page-header";
import { useBoolean } from "@/common/hooks/use-boolean";
import DwellingFormModal from "@/modules/dwellings/components/dwelling-form-modal";
import DwellingPhotoManager from "@/modules/dwellings/components/dwelling-photo-manager";
import DwellingStatusBadge from "@/modules/dwellings/components/dwelling-status-badge";
import MemberFormModal from "@/modules/dwellings/components/member-form-modal";
import MemberList from "@/modules/dwellings/components/member-list";
import ShareSummaryModal from "@/modules/census/components/share-summary-modal";
import { approvedMessageOf } from "@/modules/census/utils/summary-share";
import { useDeleteFamily } from "@/modules/dwellings/hooks/use-delete-family";
import { useDeleteMember } from "@/modules/dwellings/hooks/use-delete-member";
import { useDwellingPhotos } from "@/modules/dwellings/hooks/use-dwelling-photos";
import { useGetDwelling } from "@/modules/dwellings/hooks/use-get-dwelling";
import {
  dwellingOtherRecipientsOf,
  dwellingRecipientsOf,
  dwellingSummaryOf,
} from "@/modules/dwellings/utils/dwelling-summary";
import { headOf } from "@/modules/dwellings/utils/member-form";

interface IDwellingSearch {
  /** Recién aprobada desde una solicitud: abre «Enviar resumen» al entrar. */
  enviar?: boolean;
}

export const Route = createFileRoute("/_app/viviendas/$dwellingId")({
  validateSearch: (search: Record<string, unknown>): IDwellingSearch => ({
    enviar: search.enviar === true ? true : undefined,
  }),
  component: DwellingPage,
});

/* Filas con línea en celular; en escritorio, las tres lado a lado (cada una con su línea abajo). */
const DATA_ROWS_CLASS = "divide-y divide-border md:grid md:grid-cols-3 md:gap-x-8 md:divide-y-0 md:[&>*]:border-b md:[&>*]:border-border";

/**
 * Detalle de una vivienda, como la revisión de solicitudes y sin cajas: los datos en filas y, debajo,
 * los integrantes en cards por familia. «Agregar familia» y el «Agregar integrante» de cada familia
 * abren la misma modal ya con su destino. Cada escritura responde la vivienda completa y la pantalla
 * se reemplaza, sin recargar.
 */
function DwellingPage() {
  const { dwellingId } = Route.useParams();
  const search = Route.useSearch();
  const navigate = useNavigate();
  const navigateHere = Route.useNavigate();
  const showSummary = useBoolean();
  const GetDwelling = useGetDwelling();
  const DeleteFamily = useDeleteFamily();
  const DeleteMember = useDeleteMember();
  /* Aparte de la vivienda: vienen de Drive y no deben frenar el resto de la página. */
  const DwellingPhotos = useDwellingPhotos();

  const showDwellingForm = useBoolean();
  const showMemberForm = useBoolean();
  const [memberTarget, setMemberTarget] = useState<IFamilyMemberResource | null>(null);
  const [targetFamilyId, setTargetFamilyId] = useState<string>(NEW_FAMILY);
  const [removeMemberTarget, setRemoveMemberTarget] = useState<IFamilyMemberResource | null>(null);
  const [deleteFamilyTarget, setDeleteFamilyTarget] = useState<IFamilyResource | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    GetDwelling.handler(dwellingId, controller.signal);
    DwellingPhotos.handler(dwellingId, controller.signal);
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dwellingId]);

  /* La modal de edición cambia las fotos al instante: al cerrarla, se vuelven a pedir. */
  const closeDwellingForm = () => {
    showDwellingForm.off();
    DwellingPhotos.handler(dwellingId);
  };

  const { dwelling } = GetDwelling;
  const isLoading = GetDwelling.loading && dwelling === null;
  const goBack = () => navigate({ to: "/viviendas" });

  /*
    Al aprobar una solicitud se llega con `?enviar=true`: la modal sale sola una vez cargada la
    vivienda (Thony, 2026-11-30). Al cerrarla se quita de la dirección, para que recargar no la abra.
  */
  const isAfterApprove = search.enviar === true;
  const isSummaryOpen = showSummary.active || (isAfterApprove && dwelling !== null);
  /* Solo con la modal abierta: si un dato raro rompe el resumen, no se cae el detalle. */
  const shareDwelling = isSummaryOpen ? dwelling : null;
  const summaryRecipients = shareDwelling ? dwellingRecipientsOf(shareDwelling) : [];
  const closeSummary = () => {
    showSummary.off();
    if (isAfterApprove) {
      navigateHere({ search: {}, replace: true });
    }
  };

  /* A una familia (su id) o a una nueva (`NEW_FAMILY`): lo decide el botón, no la modal. */
  const openAddMember = (familyId: string) => {
    setMemberTarget(null);
    setTargetFamilyId(familyId);
    showMemberForm.on();
  };

  const openEditMember = (member: IFamilyMemberResource) => {
    setMemberTarget(member);
    showMemberForm.on();
  };

  const handleSaved = (saved: IDwellingDetailResource) => GetDwelling.onReplace(saved);

  const confirmDeleteFamily = async () => {
    if (!deleteFamilyTarget) {
      return;
    }
    const saved = await DeleteFamily.handler(deleteFamilyTarget);
    if (saved) {
      handleSaved(saved);
    }
    setDeleteFamilyTarget(null);
  };

  const confirmRemoveMember = async () => {
    if (!removeMemberTarget || !dwelling) {
      return;
    }
    const saved = await DeleteMember.handler(dwelling.id, removeMemberTarget);
    if (saved) {
      handleSaved(saved);
    }
    setRemoveMemberTarget(null);
  };

  const mapsUrl = dwelling ? mapsUrlOf(dwelling.latitude, dwelling.longitude) : null;
  const coordinates =
    dwelling && dwelling.latitude !== null && dwelling.longitude !== null
      ? `${dwelling.latitude.toFixed(DWELLING_COORDINATE_DECIMALS)}, ${dwelling.longitude.toFixed(DWELLING_COORDINATE_DECIMALS)}`
      : null;

  return (
    <PageContainer>
      {/* Cabecera: código, estado y barrio. Los demás datos van en su lista, en el cuerpo. */}
      <PageBox>
        <PageHeader
          title={dwelling?.code ?? "Vivienda"}
          isTitleNowrap
          titleAction={dwelling && <DwellingStatusBadge status={dwelling.status} />}
          back={{ label: "Volver a las viviendas", onClick: goBack }}
          isLoadingSubtitle={!dwelling}
          subtitle={dwelling && <NeighborhoodBadge neighborhood={dwelling.neighborhood} hasIcon={false} />}
          action={
            dwelling && (
              /* Agregar familia o integrante va en la lista; aquí editar la vivienda y enviar su resumen. */
              <div className="flex items-center gap-2">
                {/* Compartir, no el logo de WhatsApp: no debe confundirse con el chat de un contacto. */}
                <IconButton label="Compartir resumen" size="md" isBordered onClick={showSummary.on}>
                  <Share2 />
                </IconButton>
                <IconButton label="Editar vivienda" size="md" isBordered onClick={showDwellingForm.on}>
                  <Pencil />
                </IconButton>
              </div>
            )
          }
        />
      </PageBox>

      <PageBox isFill>
        <Loadable
          isLoading={isLoading}
          skeleton={
            <div className="space-y-4">
              <Skeleton className="h-32 w-full rounded-sm" />
              <Skeleton className="h-64 w-full rounded-sm" />
            </div>
          }
        >
          {dwelling && (
            /* Sin cajas: los datos en filas con línea y, debajo, las familias con sus cards. */
            <div className="space-y-6">
              <section>
                <SectionTitle
                  action={
                    mapsUrl && (
                      <a
                        href={mapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1.5 text-sm font-medium text-primary dark:text-blue-400"
                      >
                        <MapIcon aria-hidden className="size-4" />
                        Ver en mapa
                      </a>
                    )
                  }
                >
                  Datos
                </SectionTitle>
                <div className={DATA_ROWS_CLASS}>
                  {/* Sin luz propia, eso dice el medidor (Thony, 2026-12-08). */}
                  <DataRow icon={Zap} label="Medidor">
                    {dwelling.hasElectricity ? (
                      (dwelling.meterNumber ?? <MissingValue>Sin medidor</MissingValue>)
                    ) : (
                      <MissingValue>No tiene luz propia</MissingValue>
                    )}
                  </DataRow>
                  <DataRow icon={KeyRound} label="Vivienda propia">
                    {ownershipText(dwelling.isOwned) ?? <MissingValue>No indicado</MissingValue>}
                  </DataRow>
                  <DataRow icon={BrickWall} label="Paredes">
                    {wallMaterialText(dwelling.wallMaterial, dwelling.wallMaterialOther) ?? <MissingValue>No indicado</MissingValue>}
                  </DataRow>
                  <DataRow icon={House} label="Techo">
                    {roofMaterialText(dwelling.roofMaterial, dwelling.roofMaterialOther) ?? <MissingValue>No indicado</MissingValue>}
                  </DataRow>
                  <DataRow icon={Layers} label="Piso">
                    {floorMaterialText(dwelling.floorMaterial, dwelling.floorMaterialOther) ?? <MissingValue>No indicado</MissingValue>}
                  </DataRow>
                  <DataRow icon={Droplet} label="Agua">
                    {waterSourceText(dwelling.waterSource, dwelling.waterSourceOther) ?? <MissingValue>No indicado</MissingValue>}
                  </DataRow>
                  <DataRow icon={Signpost} label="Dirección">
                    {dwelling.address ?? <MissingValue>Sin dirección</MissingValue>}
                  </DataRow>
                  <DataRow icon={MapPin} label="Ubicación">
                    {coordinates ? (
                      <span className="rounded-md bg-muted px-2 py-1 font-mono text-xs tabular-nums">{coordinates}</span>
                    ) : (
                      <MissingValue>Sin marcar</MissingValue>
                    )}
                  </DataRow>
                  {/* Quien la registró o, si vino de afuera, quien la aprobó (Thony, 2026-12-13). */}
                  <DataRow icon={UserCheck} label="Responsable">
                    {dwelling.registeredByName ?? <MissingValue>Sin dato</MissingValue>}
                  </DataRow>
                </div>
                {dwelling.note && (
                  <p className="border-t border-border py-3 text-sm whitespace-pre-line text-foreground">{dwelling.note}</p>
                )}
              </section>

              <section>
                <SectionTitle count={DwellingPhotos.photos?.length}>Fotos</SectionTitle>
                <div className="mt-2">
                  {DwellingPhotos.loading && DwellingPhotos.photos === null ? (
                    <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                      <Skeleton className="aspect-square w-full rounded-lg" />
                    </div>
                  ) : (
                    <DwellingPhotoManager dwellingId={dwelling.id} controller={DwellingPhotos} />
                  )}
                </div>
              </section>

              <MemberList
                families={dwelling.families}
                onEditMember={openEditMember}
                onRemoveMember={setRemoveMemberTarget}
                onDeleteFamily={setDeleteFamilyTarget}
                onAddMember={(family) => openAddMember(family.id)}
                onAddFamily={() => openAddMember(NEW_FAMILY)}
              />
            </div>
          )}
        </Loadable>
      </PageBox>

      <DwellingFormModal
        open={showDwellingForm.active}
        dwelling={dwelling ?? undefined}
        onSaved={handleSaved}
        onClose={closeDwellingForm}
      />

      {/* Ya aprobada: el mensaje es solo la copia (la confirmación va antes, en la solicitud). */}
      <ShareSummaryModal
        open={isSummaryOpen}
        description={
          isAfterApprove
            ? `La vivienda quedó registrada como ${dwelling?.code ?? ""}. Envíale a la familia una copia de sus datos.`
            : "Envíale a la familia una copia de sus datos como imagen."
        }
        fileName={dwelling?.code ?? "vivienda"}
        summary={shareDwelling ? dwellingSummaryOf(shareDwelling) : null}
        recipients={summaryRecipients}
        others={shareDwelling ? dwellingOtherRecipientsOf(shareDwelling, summaryRecipients) : []}
        messageOf={(recipientName) => approvedMessageOf(recipientName, dwelling?.code ?? "")}
        onClose={closeSummary}
      />

      <MemberFormModal
        open={showMemberForm.active}
        dwelling={dwelling}
        member={memberTarget}
        familyId={targetFamilyId}
        onSaved={handleSaved}
        onClose={showMemberForm.off}
      />

      <ConfirmModal
        open={deleteFamilyTarget !== null}
        title={`¿Eliminar la «${deleteFamilyTarget ? familyNameOf(headOf(deleteFamilyTarget)) : "familia"}»?`}
        description="Se quita la familia y sus integrantes de esta vivienda. Las personas siguen en Usuarios. Esto no se puede deshacer."
        confirmLabel="Eliminar"
        variant="destructive"
        loading={DeleteFamily.loading}
        onConfirm={confirmDeleteFamily}
        onCancel={() => setDeleteFamilyTarget(null)}
      />

      <ConfirmModal
        open={removeMemberTarget !== null}
        title={`¿Quitar a «${removeMemberTarget ? fullName(removeMemberTarget) : ""}» de la vivienda?`}
        description="La persona sigue en Usuarios con sus datos. Si es el único de su familia, la familia también se quita."
        confirmLabel="Quitar"
        variant="destructive"
        loading={DeleteMember.loading}
        onConfirm={confirmRemoveMember}
        onCancel={() => setRemoveMemberTarget(null)}
      />
    </PageContainer>
  );
}
