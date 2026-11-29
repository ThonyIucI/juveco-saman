import { Button, buttonVariants } from "@juveco/ui/components/button";
import { IconButton } from "@juveco/ui/components/icon-button";
import { Skeleton } from "@juveco/ui/components/skeleton";
import { ECensusSubmissionStatus, type ICensusSubmissionDetailResource } from "@juveco/shared/census-submissions";
import { DWELLING_COORDINATE_DECIMALS, mapsUrlOf, wallMaterialText } from "@juveco/shared/dwellings";
import { formatInternationalPhone } from "@juveco/shared/phones";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { BrickWall, Check, House, Loader2, MapPin, Phone, TriangleAlert, UserRound, X, Zap } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { DetailList, DetailRow, DetailSection } from "@/common/components/detail-section";
import Loadable from "@/common/components/loadable";
import NeighborhoodBadge from "@/common/components/neighborhood-badge";
import PageBox from "@/common/components/page-box";
import PageContainer from "@/common/components/page-container";
import PageHeader from "@/common/components/page-header";
import WhatsAppButton from "@/common/components/whatsapp-button";
import { useBoolean } from "@/common/hooks/use-boolean";
import { formatShortDate } from "@/common/utils/format-date";
import RejectSubmissionModal from "@/modules/census/components/reject-submission-modal";
import SubmissionMemberList, { type TMemberDecision } from "@/modules/census/components/submission-member-list";
import SubmissionStatusBadge from "@/modules/census/components/submission-status-badge";
import {
  useApproveCensusSubmission,
  useGetCensusSubmission,
  useRejectCensusSubmission,
} from "@/modules/census/hooks/use-census-submissions";
import DwellingStatusBadge from "@/modules/dwellings/components/dwelling-status-badge";

export const Route = createFileRoute("/_app/viviendas/solicitudes/$submissionId")({
  component: SubmissionReviewPage,
});

/* Igual que el detalle de la vivienda: 1 columna en celular, 2 en escritorio. */
const DATA_LIST_COLUMNS = "md:grid-cols-[repeat(2,max-content_minmax(0,1fr))] md:gap-x-8";

const UNDECIDED_MESSAGE = "Falta decidir si algunas personas ya estaban registradas.";

/* Solo deciden quienes no coinciden por DNI y tienen parecidos; el resto se crea o se vincula solo. */
const needsDecision = (submission: ICensusSubmissionDetailResource, index: number) =>
  submission.matches[index] === null && (submission.candidates[index]?.length ?? 0) > 0;

const initialDecisions = (submission: ICensusSubmissionDetailResource): TMemberDecision[] =>
  submission.payload.members.map((_, index) => (needsDecision(submission, index) ? undefined : null));

/** Lo enviado sobre la vivienda: estado, medidor, paredes y ubicación. */
function DwellingData({ submission }: { submission: ICensusSubmissionDetailResource }) {
  const { dwelling } = submission.payload;
  const mapsUrl = mapsUrlOf(dwelling.latitude, dwelling.longitude);
  const coordinates =
    dwelling.latitude !== null && dwelling.longitude !== null
      ? `${dwelling.latitude.toFixed(DWELLING_COORDINATE_DECIMALS)}, ${dwelling.longitude.toFixed(DWELLING_COORDINATE_DECIMALS)}`
      : null;

  return (
    <DetailSection
      title="Vivienda"
      isBordered
      action={
        mapsUrl && (
          <a href={mapsUrl} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: "outline", size: "sm" })}>
            <MapPin />
            Maps
          </a>
        )
      }
    >
      <DetailList className={DATA_LIST_COLUMNS}>
        <DetailRow icon={TriangleAlert} label="Estado">
          <DwellingStatusBadge status={dwelling.status} />
        </DetailRow>
        <DetailRow icon={Zap} label="Medidor">
          {dwelling.meterNumber}
        </DetailRow>
        <DetailRow icon={BrickWall} label="Paredes">
          {wallMaterialText(dwelling.wallMaterial, dwelling.wallMaterialOther)}
        </DetailRow>
        <DetailRow icon={MapPin} label="Ubicación">
          {coordinates}
        </DetailRow>
      </DetailList>
      {dwelling.note && (
        <p className="mt-2 border-t border-border pt-3 text-sm whitespace-pre-line text-foreground">{dwelling.note}</p>
      )}
    </DetailSection>
  );
}

/** Quién la envió (para escribirle si falta algo) y el contacto del jefe sin celular. */
function SubmissionContact({ submission }: { submission: ICensusSubmissionDetailResource }) {
  const { contact } = submission.payload;
  return (
    <DetailSection title="Contacto" isBordered>
      <DetailList>
        <DetailRow
          icon={UserRound}
          label="Enviada por"
          actions={<WhatsAppButton phone={submission.submitterPhone} />}
        >
          {`${submission.submitterName} · ${formatShortDate(submission.createdAt)}`}
        </DetailRow>
        {contact && (
          <DetailRow icon={Phone} label="Avisar al jefe(a)" actions={<WhatsAppButton phone={contact.phone} />}>
            {`${contact.name} · ${formatInternationalPhone(contact.phone.countryPrefix, contact.phone.number)}`}
          </DetailRow>
        )}
      </DetailList>
    </DetailSection>
  );
}

/* Ya revisada: qué pasó con ella. */
function ReviewOutcome({ submission }: { submission: ICensusSubmissionDetailResource }) {
  const reviewedOn = submission.reviewedAt ? ` el ${formatShortDate(submission.reviewedAt)}` : "";
  if (submission.status === ECensusSubmissionStatus.REJECTED) {
    return (
      <div className="rounded-sm border border-border bg-muted px-4 py-3 text-sm">
        <p className="font-semibold text-foreground">Rechazada{reviewedOn}</p>
        {submission.rejectReason && <p className="mt-1 whitespace-pre-line text-muted-foreground">{submission.rejectReason}</p>}
      </div>
    );
  }
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-sm border border-success/40 bg-success/10 px-4 py-3 text-sm">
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

/**
 * Revisión de una solicitud del formulario público: lo enviado (vivienda, personas, contacto) y,
 * si está pendiente, «Aprobar» (crea la vivienda y lleva a ella) o «Rechazar» con motivo. Las
 * personas parecidas sin DNI se deciden antes de aprobar (ítem 17 del plan).
 */
function SubmissionReviewPage() {
  const { submissionId } = Route.useParams();
  const navigate = useNavigate();
  const GetSubmission = useGetCensusSubmission();
  const ApproveSubmission = useApproveCensusSubmission();
  const RejectSubmission = useRejectCensusSubmission();
  const showReject = useBoolean();
  const [decisions, setDecisions] = useState<TMemberDecision[]>([]);
  const [hasTriedApprove, setHasTriedApprove] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    GetSubmission.handler(submissionId, controller.signal).then((loaded) => {
      if (loaded) {
        setDecisions(initialDecisions(loaded));
        setHasTriedApprove(false);
      }
    });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [submissionId]);

  const { submission } = GetSubmission;
  const isLoading = GetSubmission.loading && submission === null;
  const isPending = submission?.status === ECensusSubmissionStatus.PENDING;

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
      navigate({ to: "/viviendas/$dwellingId", params: { dwellingId: result.dwellingId } });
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
          title={submission?.headName || "Solicitud"}
          titleAction={submission && <SubmissionStatusBadge status={submission.status} />}
          back={{ label: "Volver a las solicitudes", onClick: () => navigate({ to: "/viviendas/solicitudes" }) }}
          isLoadingSubtitle={!submission}
          subtitle={submission && <NeighborhoodBadge neighborhood={submission.neighborhood} hasIcon={false} />}
          action={
            isPending && (
              /* Una sola acción primaria: aprobar. Rechazar va como ícono con borde. */
              <div className="flex items-center gap-2">
                <IconButton label="Rechazar" size="lg" tone="destructive" isBordered onClick={showReject.on}>
                  <X />
                </IconButton>
                <Button type="button" size="lg" onClick={approve}>
                  {ApproveSubmission.loading ? <Loader2 className="animate-spin motion-reduce:animate-none" /> : <Check />}
                  Aprobar
                </Button>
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
          {submission && (
            <div className="space-y-4">
              {!isPending && <ReviewOutcome submission={submission} />}
              <DwellingData submission={submission} />
              <SubmissionMemberList
                members={submission.payload.members}
                matches={submission.matches}
                candidates={submission.candidates}
                decisions={decisions}
                hasTriedApprove={hasTriedApprove}
                onDecide={decide}
              />
              <SubmissionContact submission={submission} />
            </div>
          )}
        </Loadable>
      </PageBox>

      <RejectSubmissionModal
        open={showReject.active}
        isSubmitting={RejectSubmission.loading}
        onReject={reject}
        onClose={showReject.off}
      />
    </PageContainer>
  );
}
