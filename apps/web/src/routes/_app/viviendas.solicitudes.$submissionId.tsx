import { Button, buttonVariants } from "@juveco/ui/components/button";
import { IconButton } from "@juveco/ui/components/icon-button";
import { Skeleton } from "@juveco/ui/components/skeleton";
import { cn } from "@juveco/ui/lib/utils";
import {
  ECensusSubmissionStatus,
  type ICensusMemberInput,
  type ICensusSubmissionInput,
  type ICensusSubmissionDetailResource,
  familyIndexOf,
  isOpenSubmissionStatus,
  submissionReferenceOf,
} from "@juveco/shared/census-submissions";
import {
  DWELLING_COORDINATE_DECIMALS,
  floorMaterialText,
  mapsUrlOf,
  ownershipText,
  roofMaterialText,
  wallMaterialText,
  waterSourceText,
} from "@juveco/shared/dwellings";
import { ECensusEventType } from "@juveco/shared/census-events";
import { neighborhoodOf } from "@juveco/shared/neighborhoods";
import { fullName } from "@juveco/shared/people";
import { type IPhone, formatInternationalPhone } from "@juveco/shared/phones";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import {
  BrickWall,
  Check,
  Droplet,
  House,
  KeyRound,
  Layers,
  Loader2,
  Map as MapIcon,
  MapPin,
  Pencil,
  PhoneCall,
  Send,
  Share2,
  ShieldCheck,
  Signpost,
  X,
  Zap,
} from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { toast } from "sonner";

import ConfirmModal from "@/common/components/confirm-modal";
import { DataRow, MissingValue, SectionTitle } from "@/common/components/flat-section";
import Loadable from "@/common/components/loadable";
import PageBox from "@/common/components/page-box";
import PhotoGrid from "@/common/components/photo-grid";
import type { IOption } from "@/common/components/select";
import PageContainer from "@/common/components/page-container";
import PageHeader from "@/common/components/page-header";
import WhatsAppButton from "@/common/components/whatsapp-button";
import { useBoolean } from "@/common/hooks/use-boolean";
import { useChromeHidden } from "@/common/hooks/use-chrome-hidden";
import { formatShortDate } from "@/common/utils/format-date";
import { lastActorOf } from "@/modules/census/components/census-history";
import CensusPersonModal, { type ITakenPhone, phoneKeyOf } from "@/modules/census/components/census-person-modal";
import RejectSubmissionModal from "@/modules/census/components/reject-submission-modal";
import ShareSummaryModal from "@/modules/census/components/share-summary-modal";
import {
  submissionOtherRecipientsOf,
  submissionRecipientsOf,
  submissionSummaryOf,
} from "@/modules/census/utils/submission-summary";
import { toCensusMember, toMemberPersonValues } from "@/modules/census/utils/census-members";
import { confirmationMessageOf } from "@/modules/census/utils/summary-share";
import SubmissionMemberList, {
  SECTION_TITLE_CLASS,
  type TMemberDecision,
  familyLabelOf,
} from "@/modules/census/components/submission-member-list";
import SubmissionStatusBadge from "@/modules/census/components/submission-status-badge";
import {
  useApproveCensusSubmission,
  useCensusSubmissionPhotos,
  useGetCensusSubmission,
  useRejectCensusSubmission,
  useUpdateCensusSubmissionDwelling,
  useUpdateCensusSubmissionMembers,
} from "@/modules/census/hooks/use-census-submissions";
import { censusSubmissionPhotoUrl } from "@/modules/census/services/census.service";
import DwellingFormModal from "@/modules/dwellings/components/dwelling-form-modal";
import DwellingPhotoManager from "@/modules/dwellings/components/dwelling-photo-manager";
import DwellingStatusBadge from "@/modules/dwellings/components/dwelling-status-badge";
import type { TMemberPersonValues } from "@/modules/dwellings/utils/member-form";

export const Route = createFileRoute("/_app/viviendas/solicitudes/$submissionId")({
  component: SubmissionReviewPage,
});

const UNDECIDED_MESSAGE = "Falta decidir si algunas personas ya estaban registradas.";
/* Alto de la barra inferior de la app en celular: la barra de acciones va justo encima. */
const BOTTOM_NAV_OFFSET = "calc(4.5rem + env(safe-area-inset-bottom))";

/* Solo deciden quienes no coinciden por DNI y tienen parecidos; el resto se crea o se vincula solo. */
const needsDecision = (submission: ICensusSubmissionDetailResource, index: number) =>
  submission.matches[index] === null && (submission.candidates[index]?.length ?? 0) > 0;

const initialDecisions = (submission: ICensusSubmissionDetailResource): TMemberDecision[] =>
  submission.payload.members.map((_, index) => (needsDecision(submission, index) ? undefined : null));

/*
  Tras corregir las personas, lo ya decidido de las demás se mantiene si sigue valiendo (la
  registrada elegida aún es un parecido). `previous` ya viene alineado con las personas nuevas.
*/
const keptDecisions = (submission: ICensusSubmissionDetailResource, previous: TMemberDecision[]): TMemberDecision[] =>
  submission.payload.members.map((_, index) => {
    if (!needsDecision(submission, index)) {
      return null;
    }
    const decision = previous[index];
    const isStillValid =
      decision === null ||
      (decision !== undefined && (submission.candidates[index] ?? []).some((candidate) => candidate.userId === decision));
    return isStillValid ? decision : undefined;
  });

/** A quién se corrige (`index`) o a qué familia se agrega (`index` en `null`), con sus datos al abrir. */
interface IPersonTarget {
  index: number | null;
  family: number;
  values: TMemberPersonValues | null;
}

const plural = (count: number, singular: string, pluralText: string) => `${count} ${count === 1 ? singular : pluralText}`;

const Missing = MissingValue;

/** Arriba: barrio, jefe(a) y dos datos clave (cuándo llegó y cuántos son). */
function SubmissionSummary({ submission }: { submission: ICensusSubmissionDetailResource }) {
  const familyCount = new Set(submission.payload.members.map(familyIndexOf)).size;
  return (
    <section className="space-y-3">
      <div>
        <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <MapPin aria-hidden className="size-4" />
          {neighborhoodOf(submission.neighborhood.id)?.isWholeCenter ? "Centro poblado" : "Barrio"}:{" "}
          <span className="font-medium text-foreground">{submission.neighborhood.name}</span>
        </p>
        <h2 className="mt-1 font-heading text-xl font-semibold text-foreground">{submission.headName}</h2>
        <p className="text-sm text-muted-foreground">Jefe(a) de hogar</p>
      </div>
      <div className="grid grid-cols-2 gap-3 border-t border-border pt-3">
        <div>
          <p className="text-xs tracking-wide text-muted-foreground uppercase">Enviada</p>
          <p className="text-sm text-foreground">{formatShortDate(submission.createdAt)}</p>
        </div>
        <div>
          <p className="text-xs tracking-wide text-muted-foreground uppercase">Integrantes</p>
          <p className="text-sm text-foreground">
            {plural(submission.memberCount, "persona", "personas")}
            {familyCount > 1 && ` · ${familyCount} familias`}
          </p>
        </div>
      </div>
    </section>
  );
}

interface IDwellingDataProps {
  submission: ICensusSubmissionDetailResource;
  /** Pendiente: «Corregir vivienda». */
  onEdit?: () => void;
}

/** La vivienda en filas: estado, medidor, paredes y coordenadas, con «Ver en mapa». */
function DwellingData({ submission, onEdit }: IDwellingDataProps) {
  const { dwelling } = submission.payload;
  const mapsUrl = mapsUrlOf(dwelling.latitude, dwelling.longitude);
  return (
    <section>
      <div className="flex items-center justify-between gap-2">
        <h2 className={SECTION_TITLE_CLASS}>Vivienda</h2>
        <div className="flex items-center gap-3">
          {mapsUrl && (
            <a
              href={mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1.5 text-sm font-medium text-primary dark:text-blue-400"
            >
              <MapIcon aria-hidden className="size-4" />
              Ver en mapa
            </a>
          )}
          {/* Barrio, mapa, medidor, paredes, fotos y nota, antes de aprobar (Thony, 2026-12-01). */}
          {onEdit && (
            <IconButton label="Corregir vivienda" size="md" isBordered onClick={onEdit}>
              <Pencil />
            </IconButton>
          )}
        </div>
      </div>
      <div className="divide-y divide-border">
        <DataRow icon={ShieldCheck} label="Estado">
          <DwellingStatusBadge status={dwelling.status} />
        </DataRow>
        {/* Las solicitudes de antes del campo (2026-12-08) no lo traen: cuentan con luz. */}
        <DataRow icon={Zap} label="Medidor">
          {dwelling.hasElectricity === false ? (
            <Missing>No tiene luz propia</Missing>
          ) : (
            (dwelling.meterNumber ?? <Missing>Sin medidor</Missing>)
          )}
        </DataRow>
        <DataRow icon={KeyRound} label="Vivienda propia">
          {ownershipText(dwelling.isOwned ?? null) ?? <Missing>No indicado</Missing>}
        </DataRow>
        <DataRow icon={BrickWall} label="Paredes">
          {wallMaterialText(dwelling.wallMaterial, dwelling.wallMaterialOther) ?? <Missing>No indicado</Missing>}
        </DataRow>
        {/* Las solicitudes de antes de la ficha (2026-12-01) no traen techo, piso ni dirección. */}
        <DataRow icon={House} label="Techo">
          {roofMaterialText(dwelling.roofMaterial ?? null, dwelling.roofMaterialOther ?? null) ?? <Missing>No indicado</Missing>}
        </DataRow>
        <DataRow icon={Layers} label="Piso">
          {floorMaterialText(dwelling.floorMaterial ?? null, dwelling.floorMaterialOther ?? null) ?? (
            <Missing>No indicado</Missing>
          )}
        </DataRow>
        <DataRow icon={Droplet} label="Agua">
          {waterSourceText(dwelling.waterSource ?? null, dwelling.waterSourceOther ?? null) ?? <Missing>No indicado</Missing>}
        </DataRow>
        <DataRow icon={Signpost} label="Dirección">
          {dwelling.address ?? <Missing>Sin dirección</Missing>}
        </DataRow>
        <DataRow icon={MapPin} label="Coordenadas">
          {dwelling.latitude !== null && dwelling.longitude !== null ? (
            <span className="rounded-md bg-muted px-2 py-1 font-mono text-xs tabular-nums">
              {dwelling.latitude.toFixed(DWELLING_COORDINATE_DECIMALS)}, {dwelling.longitude.toFixed(DWELLING_COORDINATE_DECIMALS)}
            </span>
          ) : (
            <Missing>Sin marcar</Missing>
          )}
        </DataRow>
      </div>
      {dwelling.note && <p className="border-t border-border py-3 text-sm whitespace-pre-line text-foreground">{dwelling.note}</p>}
    </section>
  );
}

interface ISubmissionPhotosProps {
  submissionId: string;
  controller: ReturnType<typeof useCensusSubmissionPhotos>;
  /** Pendiente: se pueden agregar y quitar (Thony, 2026-12-01). */
  isEditable: boolean;
}

/** Las fotos que mandaron (tocar una la abre en grande); si está pendiente, también agregar o quitar. */
function SubmissionPhotos({ submissionId, controller, isEditable }: ISubmissionPhotosProps) {
  const { photos, loading: isLoading } = controller;
  return (
    <section>
      <SectionTitle count={photos?.length}>Fotos</SectionTitle>
      <div className="mt-2">
        {isLoading && photos === null ? (
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
            <Skeleton className="aspect-square w-full rounded-lg" />
          </div>
        ) : isEditable ? (
          <DwellingPhotoManager
            dwellingId={submissionId}
            controller={controller}
            photoUrlOf={(photoId) => censusSubmissionPhotoUrl(submissionId, photoId)}
          />
        ) : (
          <PhotoGrid
            photos={(photos ?? []).map((photo) => ({
              key: photo.id,
              src: censusSubmissionPhotoUrl(submissionId, photo.id),
            }))}
            emptyText="No mandaron fotos"
          />
        )}
      </div>
    </section>
  );
}

/** Quién la envió (para escribirle si falta algo) y el contacto del jefe(a) sin celular. */
function SubmissionContact({ submission }: { submission: ICensusSubmissionDetailResource }) {
  const { contact } = submission.payload;
  return (
    <section>
      <h2 className={SECTION_TITLE_CLASS}>Contacto</h2>
      {/* Fondo propio: se distingue del resto de datos, que van sobre blanco. */}
      <div className="mt-2 divide-y divide-border rounded-lg bg-muted px-3">
        <ContactRow
          icon={Send}
          label="Enviada por"
          name={submission.submitterName}
          phone={submission.submitterPhone}
        />
        {contact && <ContactRow icon={PhoneCall} label="Para avisar al jefe(a)" name={contact.name} phone={contact.phone} />}
      </div>
    </section>
  );
}

interface IContactRowProps {
  icon: typeof Send;
  label: string;
  name: string;
  phone: IPhone | null;
}

/* Ícono en círculo · etiqueta, nombre y celular · WhatsApp. */
function ContactRow({ icon: Icon, label, name, phone }: IContactRowProps) {
  return (
    <div className="flex items-center gap-3 py-3">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-background text-muted-foreground">
        <Icon aria-hidden className="size-4.5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-xs tracking-wide text-muted-foreground uppercase">{label}</p>
        <p className="text-sm font-medium wrap-break-word text-foreground">{name}</p>
        {phone && (
          <p className="text-sm text-muted-foreground tabular-nums">
            {formatInternationalPhone(phone.countryPrefix, phone.number)}
          </p>
        )}
      </div>
      <WhatsAppButton phone={phone} isBordered />
    </div>
  );
}

/* Ya revisada: qué pasó con ella. */
function ReviewOutcome({ submission }: { submission: ICensusSubmissionDetailResource }) {
  const isRejected = submission.status === ECensusSubmissionStatus.REJECTED;
  /* Quién la revisó, del registro de movimientos (Thony, 2026-12-13). */
  const reviewer = lastActorOf(submission.history, isRejected ? ECensusEventType.REJECTED : ECensusEventType.APPROVED);
  const reviewedOn = `${submission.reviewedAt ? ` el ${formatShortDate(submission.reviewedAt)}` : ""}${reviewer ? ` por ${reviewer}` : ""}`;
  if (isRejected) {
    return (
      <div className="rounded-lg bg-muted px-4 py-3 text-sm">
        <p className="font-semibold text-foreground">Rechazada{reviewedOn}</p>
        {submission.rejectReason && <p className="mt-1 whitespace-pre-line text-muted-foreground">{submission.rejectReason}</p>}
      </div>
    );
  }
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-success/10 px-4 py-3 text-sm">
      <p className="font-semibold text-foreground">Aprobada{reviewedOn}: ya está en el censo.</p>
      {submission.dwellingId && (
        <Link
          to="/viviendas/$dwellingId"
          params={{ dwellingId: submission.dwellingId }}
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          <House />
          Ver vivienda
        </Link>
      )}
    </div>
  );
}

interface IReviewActionsProps {
  isApproving: boolean;
  onReject: () => void;
  onApprove: () => void;
  className?: string;
}

/* «Rechazar» y «Aprobar». En celular van en la barra de abajo; en escritorio, en la cabecera. */
function ReviewActions({ isApproving, onReject, onApprove, className }: IReviewActionsProps) {
  return (
    <div className={cn("flex gap-2", className)}>
      <Button type="button" size="lg" variant="outline" className="flex-1 text-destructive md:flex-none" onClick={onReject}>
        <X />
        Rechazar
      </Button>
      <Button type="button" size="lg" className="flex-2 md:flex-none" onClick={onApprove}>
        {isApproving ? <Loader2 className="animate-spin motion-reduce:animate-none" /> : <Check />}
        Aprobar
      </Button>
    </div>
  );
}

/**
 * Revisión de una solicitud del formulario público, como una ficha y sin cajas dentro de cajas:
 * resumen, vivienda, integrantes (separados por familia solo si hay más de una) y contacto. Si está
 * pendiente, «Aprobar» crea la vivienda y lleva a ella; «Rechazar» pide el motivo. Los parecidos sin
 * DNI se deciden antes de aprobar (ítem 17 del plan).
 */
function SubmissionReviewPage() {
  const { submissionId } = Route.useParams();
  const navigate = useNavigate();
  const isChromeHidden = useChromeHidden();
  const GetSubmission = useGetCensusSubmission();
  const ApproveSubmission = useApproveCensusSubmission();
  const RejectSubmission = useRejectCensusSubmission();
  const UpdateMembers = useUpdateCensusSubmissionMembers();
  const UpdateDwelling = useUpdateCensusSubmissionDwelling();
  /* Aparte: vienen de Drive y no deben frenar la revisión. */
  const SubmissionPhotoList = useCensusSubmissionPhotos();
  const showReject = useBoolean();
  const showShare = useBoolean();
  const showDwellingForm = useBoolean();
  const [decisions, setDecisions] = useState<TMemberDecision[]>([]);
  const [hasTriedApprove, setHasTriedApprove] = useState(false);
  const [personTarget, setPersonTarget] = useState<IPersonTarget | null>(null);
  const [removeIndex, setRemoveIndex] = useState<number | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    GetSubmission.handler(submissionId, controller.signal).then((loaded) => {
      if (loaded) {
        setDecisions(initialDecisions(loaded));
        setHasTriedApprove(false);
      }
    });
    SubmissionPhotoList.handler(submissionId, controller.signal);
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [submissionId]);

  const { submission } = GetSubmission;
  const isLoading = GetSubmission.loading && submission === null;
  /* Pendiente o en revisión (esperando a la familia): todavía se corrige, se aprueba o se rechaza. */
  const isPending = submission ? isOpenSubmissionStatus(submission.status) : false;
  const reference = submission ? submissionReferenceOf(submission.id) : null;
  /* Solo con la modal abierta: si un dato raro rompe el resumen, no se cae la revisión. */
  const shareSubmission = showShare.active ? submission : null;
  const shareRecipients = shareSubmission ? submissionRecipientsOf(shareSubmission) : [];

  const members = submission?.payload.members ?? [];
  /* Dos personas de la casa no comparten celular: los de las demás (no el de quien se corrige). */
  const takenPhones: ITakenPhone[] = members.flatMap((member, index) =>
    index !== personTarget?.index && member.person.phone
      ? [{ phone: phoneKeyOf(member.person.phone), name: fullName(member.person) }]
      : [],
  );
  const removeTarget = removeIndex === null ? null : (members[removeIndex] ?? null);
  /* «Familia 2: Ana Pérez Ruiz»: con el nombre del jefe(a), por si todas llevan los mismos apellidos. */
  const familyIndexes = [...new Set(members.map(familyIndexOf))].sort((first, second) => first - second);
  const familyOptions: IOption[] = familyIndexes.map((familyIndex, position) => {
    const familyMembers = members.filter((member) => familyIndexOf(member) === familyIndex);
    const head = familyMembers.find((member) => member.isHead) ?? familyMembers[0];
    return {
      value: String(familyIndex),
      label: head ? `Familia ${position + 1}: ${fullName(head.person)}` : familyLabelOf(familyMembers, position),
    };
  });

  /*
    Corregir antes de aprobar (Thony, 2026-12-01): se guarda en la solicitud y vuelve con las
    coincidencias por DNI y los parecidos de las personas nuevas.
  */
  const saveMembers = async (
    next: ICensusMemberInput[],
    alignedDecisions: TMemberDecision[],
    message: string,
  ): Promise<boolean> => {
    if (!submission || UpdateMembers.loading) {
      return false;
    }
    const updated = await UpdateMembers.handler(submission.id, next, message);
    if (!updated) {
      return false;
    }
    GetSubmission.onReplace(updated);
    setDecisions(keptDecisions(updated, alignedDecisions));
    setHasTriedApprove(false);
    return true;
  };

  /* Un solo jefe(a) por familia: si se marca a otra persona, la anterior deja de serlo. */
  const savePerson = (values: TMemberPersonValues, family: number): Promise<boolean> => {
    if (!submission || !personTarget) {
      return Promise.resolve(false);
    }
    const { index } = personTarget;
    const saved = toCensusMember(values, family, submission.payload.dwelling.neighborhoodId);
    const cleared = values.isHead
      ? members.map((member) => (familyIndexOf(member) === family ? { ...member, isHead: false } : member))
      : members;
    if (index === null) {
      return saveMembers([...cleared, saved], [...decisions, undefined], "Persona agregada a la solicitud");
    }
    return saveMembers(
      cleared.map((member, position) => (position === index ? saved : member)),
      decisions.map((decision, position) => (position === index ? undefined : decision)),
      "Persona corregida",
    );
  };

  const saveDwelling = async (dwelling: ICensusSubmissionInput["dwelling"]): Promise<boolean> => {
    if (!submission || UpdateDwelling.loading) {
      return false;
    }
    const updated = await UpdateDwelling.handler(submission.id, dwelling);
    if (updated) {
      GetSubmission.onReplace(updated);
    }
    return updated !== null;
  };

  const confirmRemove = async () => {
    if (removeIndex === null) {
      return;
    }
    const isRemoved = await saveMembers(
      members.filter((_, position) => position !== removeIndex),
      decisions.filter((_, position) => position !== removeIndex),
      "Persona quitada de la solicitud",
    );
    if (isRemoved) {
      setRemoveIndex(null);
    }
  };

  const memberEditing = {
    onEdit: (index: number) => {
      const member = members[index];
      if (member) {
        setPersonTarget({ index, family: familyIndexOf(member), values: toMemberPersonValues(member) });
      }
    },
    onRemove: setRemoveIndex,
    onAdd: (family: number) => setPersonTarget({ index: null, family, values: null }),
  };

  const decide = (index: number, decision: string | null) =>
    setDecisions((current) => current.map((value, position) => (position === index ? decision : value)));

  const approve = async () => {
    if (!submission || ApproveSubmission.loading) {
      return;
    }
    if (decisions.some((decision) => decision === undefined)) {
      setHasTriedApprove(true);
      toast.error(UNDECIDED_MESSAGE);
      return;
    }
    const result = await ApproveSubmission.handler(
      submission.id,
      decisions.map((decision) => decision ?? null),
    );
    if (result) {
      /* Con `enviar`: al llegar se ofrece mandarle el resumen a la familia (Thony, 2026-11-30). */
      navigate({ to: "/viviendas/$dwellingId", params: { dwellingId: result.dwellingId }, search: { enviar: true } });
    }
  };

  const reject = async (reason: string) => {
    if (!submission) {
      return;
    }
    const updated = await RejectSubmission.handler(submission.id, reason);
    if (updated) {
      GetSubmission.onReplace(updated);
      showReject.off();
    }
  };

  return (
    <PageContainer>
      <PageBox>
        <PageHeader
          title={reference ? `Solicitud ${reference}` : "Solicitud"}
          titleAction={submission && <SubmissionStatusBadge status={submission.status} />}
          back={{ label: "Volver a las solicitudes", onClick: () => navigate({ to: "/viviendas/solicitudes" }) }}
          action={
            isPending && (
              <div className="flex items-center gap-2">
                {/* Antes de aprobar, mandarle los datos a la familia para que los confirme (Thony, 2026-11-30). */}
                <IconButton label="Compartir resumen" size="md" isBordered onClick={showShare.on}>
                  <Share2 />
                </IconButton>
                <ReviewActions
                  className="hidden md:flex"
                  isApproving={ApproveSubmission.loading}
                  onReject={showReject.on}
                  onApprove={approve}
                />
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
              <Skeleton className="h-24 w-full rounded-sm" />
              <Skeleton className="h-48 w-full rounded-sm" />
              <Skeleton className="h-64 w-full rounded-sm" />
            </div>
          }
        >
          {submission && (
            /* En escritorio, dos columnas: la casa a la izquierda y las personas a la derecha. */
            <div className="grid gap-8 lg:grid-cols-2 lg:gap-12">
              <div className="space-y-6">
                {!isPending && <ReviewOutcome submission={submission} />}
                <SubmissionSummary submission={submission} />
                <DwellingData submission={submission} onEdit={isPending ? showDwellingForm.on : undefined} />
                {/* Rechazada, sus fotos ya se fueron a la papelera de Drive. */}
                {submission.status !== ECensusSubmissionStatus.REJECTED && (
                  <SubmissionPhotos
                    submissionId={submission.id}
                    controller={SubmissionPhotoList}
                    isEditable={isPending}
                  />
                )}
                <SubmissionContact submission={submission} />
              </div>
              <SubmissionMemberList
                members={submission.payload.members}
                matches={submission.matches}
                candidates={submission.candidates}
                decisions={decisions}
                hasTriedApprove={hasTriedApprove}
                onDecide={decide}
                editing={isPending ? memberEditing : undefined}
              />
            </div>
          )}
        </Loadable>
      </PageBox>

      {/* Celular: las acciones abajo, siempre a mano, encima de la barra de navegación. */}
      {isPending && (
        <div
          style={{ bottom: isChromeHidden ? 0 : BOTTOM_NAV_OFFSET }}
          className="sticky z-20 -mx-4 mt-auto border-t border-border bg-card/95 px-4 py-3 backdrop-blur transition-[bottom] duration-200 ease-out md:hidden"
        >
          <ReviewActions isApproving={ApproveSubmission.loading} onReject={showReject.on} onApprove={approve} />
        </div>
      )}

      {/* Por aprobar: el mensaje pide confirmar quiénes viven y lista todo lo que falta. */}
      <ShareSummaryModal
        open={showShare.active}
        description="Envíale a la familia sus datos para que los confirme antes de aprobar."
        fileName={reference ?? "datos-por-confirmar"}
        summary={shareSubmission ? submissionSummaryOf(shareSubmission) : null}
        recipients={shareRecipients}
        others={shareSubmission ? submissionOtherRecipientsOf(shareSubmission, shareRecipients) : []}
        messageOf={(recipientName) =>
          submission
            ? confirmationMessageOf(recipientName, {
                reference: reference ?? "",
                members: submission.payload.members,
                dwelling: submission.payload.dwelling,
                hasPhotos: (SubmissionPhotoList.photos?.length ?? 0) > 0,
              })
            : ""
        }
        onClose={showShare.off}
      />

      <CensusPersonModal
        open={personTarget !== null}
        initialValues={personTarget?.values ?? null}
        isFirstPerson={false}
        takenPhones={takenPhones}
        isReview
        isSaving={UpdateMembers.loading}
        familyOptions={familyOptions}
        initialFamily={personTarget?.family ?? 0}
        onSave={savePerson}
        onClose={() => setPersonTarget(null)}
      />

      {submission && (
        <DwellingFormModal
          open={showDwellingForm.active}
          submission={{
            submissionId: submission.id,
            dwelling: submission.payload.dwelling,
            photos: SubmissionPhotoList,
            photoUrlOf: (photoId) => censusSubmissionPhotoUrl(submission.id, photoId),
            onSave: saveDwelling,
          }}
          onSaved={() => undefined}
          onClose={showDwellingForm.off}
        />
      )}

      <ConfirmModal
        open={removeTarget !== null}
        title={`¿Quitar a ${removeTarget ? fullName(removeTarget.person) : ""} de la solicitud?`}
        description="No se borra a nadie del padrón: solo deja de estar en esta solicitud."
        confirmLabel="Quitar"
        variant="destructive"
        loading={UpdateMembers.loading}
        onConfirm={confirmRemove}
        onCancel={() => setRemoveIndex(null)}
      />

      <RejectSubmissionModal
        open={showReject.active}
        isSubmitting={RejectSubmission.loading}
        onReject={reject}
        onClose={showReject.off}
      />
    </PageContainer>
  );
}
