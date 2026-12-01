import { Button } from "@juveco/ui/components/button";
import { Label } from "@juveco/ui/components/label";
import { Textarea } from "@juveco/ui/components/textarea";
import { cn } from "@juveco/ui/lib/utils";
import {
  DEFAULT_DWELLING_STATUS,
  DWELLING_METER_MAX_LENGTH,
  DWELLING_NEIGHBORHOOD_REQUIRED_MESSAGE,
  DWELLING_TEXT_MAX_LENGTH,
  DWELLING_WALL_MATERIAL_OTHER_MAX_LENGTH,
  DWELLING_WALL_MATERIAL_OTHER_REQUIRED_MESSAGE,
  EDwellingStatus,
  EWallMaterial,
  type IDwellingDetailResource,
  type IDwellingInput,
  type IDwellingResource,
  dwellingStatusLabels,
  isDwellingStatus,
  isWallMaterial,
  meterAlreadyUsedMessage,
  wallMaterialLabels,
} from "@juveco/shared/dwellings";
import { type TPopulatedCenterId, wholeCenterZoneOf } from "@juveco/shared/neighborhoods";
import { PHOTOS_MAX } from "@juveco/shared/photos";
import { useForm, useStore } from "@tanstack/react-form";
import { ChevronLeft, ChevronRight, TriangleAlert, Zap } from "lucide-react";
import { useEffect, useState } from "react";

import ConfirmModal from "@/common/components/confirm-modal";
import FieldError from "@/common/components/field-error";
import FieldLabel from "@/common/components/field-label";
import FormSubmitButtons from "@/common/components/form-submit-buttons";
import InfoTip from "@/common/components/info-tip";
import Modal from "@/common/components/modal";
import PhotoGrid from "@/common/components/photo-grid";
import PlaceFields from "@/common/components/place-fields";
import Select, { type IOption } from "@/common/components/select";
import Stepper from "@/common/components/stepper";
import TextField from "@/common/components/text-field";
import type { ICoordinates } from "@/common/hooks/use-current-position";
import { useLocalPhotos } from "@/common/hooks/use-local-photos";
import DwellingPhotoManager, { type IPhotoController } from "@/modules/dwellings/components/dwelling-photo-manager";
import { useDwellingPhotos } from "@/modules/dwellings/hooks/use-dwelling-photos";
import { useFindMeterMatches } from "@/modules/dwellings/hooks/use-find-meter-matches";
import { useGetNextDwellingCode } from "@/modules/dwellings/hooks/use-get-next-dwelling-code";
import { useSaveDwelling } from "@/modules/dwellings/hooks/use-save-dwelling";

import DwellingLocationStep from "./dwelling-location-step";

const FORM_ID = "dwelling-form";
/* Se espera a que deje de escribir antes de preguntarle al servidor por el medidor. */
const METER_MATCH_DEBOUNCE_MS = 400;
const WALL_MATERIAL_HELP = "Elige el material de las paredes. Si hay varios, el que más predomina.";
const METER_HELP = "Número que se encuentra escrito en el medidor de luz.";
/* Botón de solo chevron en celular; el nombre queda en `aria-label` para el lector de pantalla. */
const COMPACT_NAV_CLASS = "max-sm:flex-none! max-sm:px-3";
const COMPACT_NAV_TEXT_CLASS = "hidden sm:inline";

const STATUS_OPTIONS: IOption[] = Object.entries(dwellingStatusLabels).map(([value, label]) => ({ value, label }));
const MATERIAL_OPTIONS: IOption[] = Object.entries(wallMaterialLabels).map(([value, label]) => ({ value, label }));

interface IDwellingFormValues {
  neighborhoodId: string;
  meterNumber: string;
  status: EDwellingStatus;
  wallMaterial: EWallMaterial | "";
  wallMaterialOther: string;
  position: ICoordinates | null;
  note: string;
}

type TFieldName = keyof IDwellingFormValues;

/* Los campos de cada paso: «Siguiente» valida solo los del paso actual. */
const STEPS: readonly { title: string; fields: readonly TFieldName[] }[] = [
  {
    title: "Vivienda",
    fields: ["neighborhoodId", "meterNumber", "status", "wallMaterial", "wallMaterialOther"],
  },
  { title: "Ubicación", fields: ["position"] },
  /* Las fotos no son del formulario: se suben aparte (al crear, apenas se registra la vivienda). */
  { title: "Fotos", fields: [] },
  { title: "Nota", fields: ["note"] },
];
const FIRST_STEP = 0;
const LOCATION_STEP = 1;
const PHOTOS_STEP = 2;
const NOTE_STEP = 3;
const LAST_STEP = STEPS.length - 1;

/** Lo que se carga en el formulario: una vivienda guardada o la de una solicitud. */
type TDwellingSource = IDwellingInput & { neighborhoodId: string };

const sourceOf = (dwelling: IDwellingResource): TDwellingSource => ({ ...dwelling, neighborhoodId: dwelling.neighborhood.id });

/* Una nueva arranca en la zona del pueblo elegido en el menú, si ese pueblo no tiene barrios. */
const buildDefaults = (dwelling?: TDwellingSource, defaultNeighborhoodId = ""): IDwellingFormValues => ({
  neighborhoodId: dwelling?.neighborhoodId ?? defaultNeighborhoodId,
  meterNumber: dwelling?.meterNumber ?? "",
  status: dwelling?.status ?? DEFAULT_DWELLING_STATUS,
  wallMaterial: dwelling?.wallMaterial ?? "",
  wallMaterialOther: dwelling?.wallMaterialOther ?? "",
  position:
    dwelling && dwelling.latitude !== null && dwelling.longitude !== null
      ? { latitude: dwelling.latitude, longitude: dwelling.longitude }
      : null,
  note: dwelling?.note ?? "",
});

const toPayload = (value: IDwellingFormValues): IDwellingInput => {
  const material = isWallMaterial(value.wallMaterial) ? value.wallMaterial : null;
  return {
    meterNumber: value.meterNumber.trim() || null,
    latitude: value.position?.latitude ?? null,
    longitude: value.position?.longitude ?? null,
    status: isDwellingStatus(value.status) ? value.status : DEFAULT_DWELLING_STATUS,
    wallMaterial: material,
    wallMaterialOther: material === EWallMaterial.OTHER ? value.wallMaterialOther.trim() || null : null,
    note: value.note.trim() || null,
  };
};

const TEXTAREA_CLASS =
  "min-h-24 rounded-lg border border-field-border bg-field px-4 py-3 text-sm font-medium focus-visible:ring-4 focus-visible:ring-ring/30 md:text-sm dark:bg-field";

/** Una vivienda lista para guardar, esperando que se confirme el código que se le asignará. */
interface IPendingCreate {
  neighborhoodId: string;
  payload: IDwellingInput;
  code: string;
}

/**
 * La vivienda de una solicitud pendiente, que aún no existe (Thony, 2026-12-01): se corrige antes de
 * aprobar, también el barrio (el código se asigna recién al aprobar). Las fotos son las de la solicitud.
 */
export interface ISubmissionDwellingEdit {
  submissionId: string;
  dwelling: TDwellingSource;
  photos: IPhotoController;
  photoUrlOf: (photoId: string) => string;
  /** `true` si se guardó: recién ahí se cierra. */
  onSave: (dwelling: TDwellingSource) => Promise<boolean>;
}

interface IDwellingFormModalProps {
  open: boolean;
  /** En vez de `dwelling`: corregir la de una solicitud. */
  submission?: ISubmissionDwellingEdit;
  /** Sin vivienda: alta. Con vivienda: edición (el barrio no cambia). */
  dwelling?: IDwellingResource;
  /** El pueblo elegido en el menú: una nueva arranca ahí. `null` es «Todos». */
  populatedCenterId?: TPopulatedCenterId | null;
  onSaved: (dwelling: IDwellingDetailResource) => void;
  onClose: () => void;
}

/**
 * Registrar o editar una vivienda en cuatro pasos: Vivienda, Ubicación (mapa con pin), Fotos y Nota.
 * Los pasos quedan montados (los inactivos ocultos), así «Anterior» no pierde lo escrito.
 * Al crear, al elegir el barrio se muestra el código que le tocará («SR-0001») y al guardar
 * una confirmación lo repite; si no tiene medidor, la confirmación lo advierte. Un medidor
 * repetido solo avisa: varias casas pueden compartirlo. Al editar se puede saltar a cualquier paso.
 */
export default function DwellingFormModal({
  open,
  dwelling,
  submission,
  populatedCenterId = null,
  onSaved,
  onClose,
}: IDwellingFormModalProps) {
  const isEdit = Boolean(dwelling || submission);
  const source = submission?.dwelling ?? (dwelling ? sourceOf(dwelling) : undefined);
  const defaultNeighborhoodId = populatedCenterId ? (wholeCenterZoneOf(populatedCenterId)?.id ?? "") : "";
  const SaveDwelling = useSaveDwelling();
  const NextCode = useGetNextDwellingCode();
  const MeterMatches = useFindMeterMatches();
  const [pending, setPending] = useState<IPendingCreate | null>(null);
  const [step, setStep] = useState(FIRST_STEP);
  /* Al crear, las fotos esperan en el aparato hasta que exista la vivienda; al editar, van directo. */
  const NewPhotos = useLocalPhotos();
  const SavedPhotos = useDwellingPhotos();

  const form = useForm({
    defaultValues: buildDefaults(source, defaultNeighborhoodId),
    onSubmit: async ({ value }) => {
      const payload = toPayload(value);
      if (submission) {
        if (await submission.onSave({ ...payload, neighborhoodId: value.neighborhoodId })) {
          onClose();
        }
        return;
      }
      if (dwelling) {
        const saved = await SaveDwelling.update(dwelling.id, payload);
        if (saved) {
          onSaved(saved);
          onClose();
        }
        return;
      }
      if (!value.neighborhoodId) {
        return;
      }
      /* El código se pide de nuevo al guardar: es el que se confirma y el que se manda. */
      const next = await NextCode.handler(value.neighborhoodId);
      if (next) {
        setPending({ neighborhoodId: value.neighborhoodId, payload, code: next.code });
      }
    },
    /* Si el error quedó en un paso que no se ve, se vuelve a ese paso. */
    onSubmitInvalid: () => {
      const invalidStep = STEPS.findIndex((item) => hasStepErrors(item.fields));
      if (invalidStep >= 0) {
        setStep(invalidStep);
      }
    },
  });

  const hasStepErrors = (fields: readonly TFieldName[]): boolean =>
    fields.some((name) => (form.getFieldMeta(name)?.errors.length ?? 0) > 0);

  const isDirty = useStore(form.store, (state) => state.isDirty);
  const neighborhoodId = useStore(form.store, (state) => state.values.neighborhoodId);
  const meterNumber = useStore(form.store, (state) => state.values.meterNumber);
  const wallMaterial = useStore(form.store, (state) => state.values.wallMaterial);
  const position = useStore(form.store, (state) => state.values.position);
  const trimmedMeter = meterNumber.trim();

  useEffect(() => {
    if (open) {
      form.reset(buildDefaults(source, defaultNeighborhoodId));
      setPending(null);
      setStep(FIRST_STEP);
      NextCode.clear();
      MeterMatches.clear();
      NewPhotos.clear();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, dwelling, submission?.submissionId]);

  /* Al editar, las fotos que ya tiene (de Drive). */
  useEffect(() => {
    if (!open || !dwelling) {
      return;
    }
    const controller = new AbortController();
    SavedPhotos.handler(dwelling.id, controller.signal);
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, dwelling?.id]);

  /* El código que le tocará, ya al elegir el barrio. */
  useEffect(() => {
    if (!open || isEdit || !neighborhoodId) {
      NextCode.clear();
      return;
    }
    const controller = new AbortController();
    NextCode.handler(neighborhoodId, controller.signal);
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, isEdit, neighborhoodId]);

  /* Medidor repetido: se pregunta al dejar de escribir. */
  useEffect(() => {
    if (!open || trimmedMeter === "") {
      MeterMatches.clear();
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(
      () => MeterMatches.handler(trimmedMeter, dwelling?.id, controller.signal),
      METER_MATCH_DEBOUNCE_MS,
    );
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, trimmedMeter, dwelling?.id]);

  /* Valida solo los campos de un paso; los demás pasos no se tocan. */
  const validateStep = async (index: number): Promise<boolean> => {
    await Promise.all(STEPS[index].fields.map((name) => form.validateField(name, "submit")));
    return !hasStepErrors(STEPS[index].fields);
  };

  const goNext = async () => {
    if (step >= LAST_STEP) {
      return;
    }
    if (await validateStep(step)) {
      setStep(step + 1);
    }
  };

  const goBack = () => setStep(Math.max(FIRST_STEP, step - 1));

  /* Atrás, libre. Adelante: al editar se salta directo; al crear, de a un paso y validando. */
  const goToStep = (target: number) => {
    if (isEdit || target <= step) {
      setStep(target);
      return;
    }
    goNext();
  };

  const confirmCreate = async () => {
    if (!pending || SaveDwelling.loading || SavedPhotos.isSaving) {
      return;
    }
    const saved = await SaveDwelling.create({
      ...pending.payload,
      neighborhoodId: pending.neighborhoodId,
      expectedCode: pending.code,
    });
    if (saved) {
      /* Ya existe la vivienda: ahora sus fotos. Si fallan, la vivienda queda y se agregan desde su detalle. */
      if (NewPhotos.photos.length > 0) {
        await SavedPhotos.add(
          saved.id,
          NewPhotos.photos.map((photo) => photo.blob),
        );
      }
      setPending(null);
      onSaved(saved);
      onClose();
      return;
    }
    /* Si otro ocupó el código, se pide el nuevo y se vuelve a confirmar. */
    setPending(null);
    await NextCode.handler(pending.neighborhoodId);
  };

  const confirmDescription = pending
    ? pending.payload.meterNumber
      ? `Se le asignará el código ${pending.code}.`
      : `Esta vivienda no tiene medidor. Se le asignará el código ${pending.code}.`
    : undefined;

  const isLastStep = step === LAST_STEP;
  const isOtherMaterial = wallMaterial === EWallMaterial.OTHER;
  /* Al editar, guardar está siempre a mano; al crear, «Siguiente» hasta el último paso. */
  const showSubmit = isEdit || isLastStep;
  /*
    En celular, Anterior y Siguiente van solo con su chevron cuando son tres botones (al editar,
    junto a «Guardar cambios»): con texto no entran. Con dos, hay espacio y llevan su texto
    (Thony, 2026-11-30).
  */
  const footerButtonCount = 1 + Number(!isLastStep) + Number(showSubmit);
  const isCompactNav = footerButtonCount >= 3;

  return (
    <>
      <Modal
        /* Fotos elegidas y sin subir también cuentan: cerrar las perdería. */
        isDirty={isDirty || NewPhotos.photos.length > 0}
        open={open}
        title={submission ? "Corregir vivienda" : isEdit ? `Editar ${dwelling?.code ?? "vivienda"}` : "Nueva vivienda"}
        width="lg"
        onClose={onClose}
        footer={
          <form.Subscribe selector={(state) => state.isSubmitting}>
            {(isSubmitting) => (
              <>
                {/* Anterior y Siguiente siempre a la vista; guardar, en el último paso (o siempre, al editar). */}
                <Button
                  type="button"
                  variant="outline"
                  aria-label="Anterior"
                  className={cn(isCompactNav && COMPACT_NAV_CLASS)}
                  disabled={step === FIRST_STEP}
                  onClick={goBack}
                >
                  <ChevronLeft />
                  <span className={cn(isCompactNav && COMPACT_NAV_TEXT_CLASS)}>Anterior</span>
                </Button>
                {!isLastStep && (
                  <Button
                    type="button"
                    variant={isEdit ? "outline" : "default"}
                    aria-label="Siguiente"
                    className={cn(isCompactNav && COMPACT_NAV_CLASS)}
                    onClick={goNext}
                  >
                    <span className={cn(isCompactNav && COMPACT_NAV_TEXT_CLASS)}>Siguiente</span>
                    <ChevronRight />
                  </Button>
                )}
                {showSubmit && (
                  <FormSubmitButtons
                    formId={FORM_ID}
                    isSubmitting={isSubmitting}
                    label={isEdit ? "Guardar cambios" : "Registrar vivienda"}
                  />
                )}
              </>
            )}
          </form.Subscribe>
        }
      >
        <div className="mb-5">
          <Stepper steps={STEPS} current={step} onStepClick={goToStep} />
        </div>

        <form
          id={FORM_ID}
          onSubmit={(event) => {
            event.preventDefault();
            event.stopPropagation();
            /* Enter en un paso intermedio (al crear) avanza; no guarda a medias. */
            if (!isEdit && !isLastStep) {
              goNext();
              return;
            }
            if (!form.state.isSubmitting) {
              form.handleSubmit();
            }
          }}
        >
          {/* Paso 1 · Vivienda */}
          <div hidden={step !== 0} className="grid gap-4 sm:grid-cols-2">
            <form.Field
              name="neighborhoodId"
              validators={{
                onSubmit: ({ value }) =>
                  !dwelling && !value ? { message: DWELLING_NEIGHBORHOOD_REQUIRED_MESSAGE } : undefined,
              }}
            >
              {(field) => (
                <>
                  {/*
                    El pueblo y el barrio no cambian al editar (el código lleva sus iniciales): bloqueados.
                    En una solicitud sí: aún no tiene código.
                  */}
                  <PlaceFields
                    id={field.name}
                    defaultPopulatedCenterId={isEdit ? undefined : (populatedCenterId ?? undefined)}
                    isDisabled={Boolean(dwelling)}
                    value={field.state.value}
                    errors={field.state.meta.errors}
                    onBlur={field.handleBlur}
                    onChange={field.handleChange}
                  />
                  {!isEdit && NextCode.code && (
                    <p className="text-sm text-muted-foreground sm:col-span-2">
                      Se le asignará <span className="font-mono font-semibold text-foreground">{NextCode.code}</span>
                    </p>
                  )}
                </>
              )}
            </form.Field>

            <form.Field name="meterNumber">
              {(field) => (
                <div className="space-y-2">
                  <TextField
                    id={field.name}
                    label="Número de medidor"
                    isOptional
                    labelAction={<InfoTip label="Ayuda sobre el número de medidor">{METER_HELP}</InfoTip>}
                    icon={Zap}
                    inputMode="numeric"
                    autoComplete="off"
                    maxLength={DWELLING_METER_MAX_LENGTH}
                    placeholder="Ingresa el número de medidor"
                    value={field.state.value}
                    errors={field.state.meta.errors}
                    onBlur={field.handleBlur}
                    onValueChange={field.handleChange}
                  />
                  {/* Se deja guardar igual: varias casas pueden compartir medidor. */}
                  {MeterMatches.matches.length > 0 && (
                    <p role="status" className="flex items-start gap-1.5 text-sm font-medium text-yellow">
                      <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
                      {meterAlreadyUsedMessage(MeterMatches.matches.map((match) => match.code))}
                    </p>
                  )}
                </div>
              )}
            </form.Field>

            <form.Field name="status">
              {(field) => (
                <div className="space-y-2">
                  <Label htmlFor={field.name}>Estado de la vivienda</Label>
                  <Select
                    inputId={field.name}
                    options={STATUS_OPTIONS}
                    isSearchable={false}
                    value={STATUS_OPTIONS.find((option) => option.value === field.state.value) ?? null}
                    onBlur={field.handleBlur}
                    onChange={(option) =>
                      field.handleChange((option?.value ?? DEFAULT_DWELLING_STATUS) as EDwellingStatus)
                    }
                  />
                </div>
              )}
            </form.Field>

            <form.Field name="wallMaterial">
              {(field) => (
                <div className="space-y-2">
                  <FieldLabel
                    htmlFor={field.name}
                    isOptional
                    action={<InfoTip label="Ayuda sobre el material de las paredes">{WALL_MATERIAL_HELP}</InfoTip>}
                  >
                    Material de las paredes
                  </FieldLabel>
                  <Select
                    inputId={field.name}
                    options={MATERIAL_OPTIONS}
                    placeholder="Elige el material"
                    isClearable
                    isSearchable={false}
                    value={MATERIAL_OPTIONS.find((option) => option.value === field.state.value) ?? null}
                    onBlur={field.handleBlur}
                    onChange={(option) => field.handleChange((option?.value ?? "") as EWallMaterial | "")}
                  />
                </div>
              )}
            </form.Field>

            {isOtherMaterial && (
              <form.Field
                name="wallMaterialOther"
                validators={{
                  onSubmit: ({ value, fieldApi }) =>
                    fieldApi.form.getFieldValue("wallMaterial") === EWallMaterial.OTHER && value.trim() === ""
                      ? { message: DWELLING_WALL_MATERIAL_OTHER_REQUIRED_MESSAGE }
                      : undefined,
                }}
              >
                {(field) => (
                  <div className="sm:col-span-2">
                    <TextField
                      id={field.name}
                      label="Especifica el material"
                      autoComplete="off"
                      maxLength={DWELLING_WALL_MATERIAL_OTHER_MAX_LENGTH}
                      placeholder="Ingresa el material"
                      value={field.state.value}
                      errors={field.state.meta.errors}
                      onBlur={field.handleBlur}
                      onValueChange={field.handleChange}
                    />
                  </div>
                )}
              </form.Field>
            )}
          </div>

          {/* Paso 2 · Ubicación. El mapa se monta solo mientras se ve: Leaflet mide su caja al nacer. */}
          <div hidden={step !== LOCATION_STEP}>
            {step === LOCATION_STEP && (
              <form.Field name="position">
                {(field) => (
                  <DwellingLocationStep
                    position={position}
                    neighborhoodId={neighborhoodId || null}
                    onChange={(next) => field.handleChange(next)}
                  />
                )}
              </form.Field>
            )}
          </div>

          {/* Paso 3 · Fotos (opcional). Al editar se guardan al instante, sin esperar «Guardar cambios». */}
          <div hidden={step !== PHOTOS_STEP} className="space-y-3">
            <p className="text-sm text-muted-foreground">
              {isEdit
                ? "Las fotos se guardan al instante en Google Drive."
                : `Opcional: la fachada y los daños, hasta ${PHOTOS_MAX}. Se suben al registrar la vivienda.`}
            </p>
            {submission ? (
              <DwellingPhotoManager
                dwellingId={submission.submissionId}
                controller={submission.photos}
                photoUrlOf={submission.photoUrlOf}
              />
            ) : dwelling ? (
              <DwellingPhotoManager dwellingId={dwelling.id} controller={SavedPhotos} />
            ) : (
              <PhotoGrid
                photos={NewPhotos.photos.map((photo) => ({ key: photo.key, src: photo.url }))}
                onAdd={NewPhotos.add}
                onRemove={(photo) => NewPhotos.remove(photo.key)}
                isBusy={NewPhotos.isAdding}
              />
            )}
          </div>

          {/* Paso 4 · Nota. */}
          <div hidden={step !== NOTE_STEP} className="space-y-4">
            <form.Field name="note">
              {(field) => (
                <div className="space-y-2">
                  <Label htmlFor={field.name} isOptional>Nota</Label>
                  <Textarea
                    id={field.name}
                    name={field.name}
                    rows={3}
                    maxLength={DWELLING_TEXT_MAX_LENGTH}
                    placeholder="Ingresa una nota: referencias, daños, lo que haga falta"
                    aria-invalid={field.state.meta.errors.length > 0}
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(event) => field.handleChange(event.target.value)}
                    className={TEXTAREA_CLASS}
                  />
                  <FieldError errors={field.state.meta.errors} />
                </div>
              )}
            </form.Field>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={pending !== null}
        title="¿Registrar la vivienda?"
        description={confirmDescription}
        confirmLabel="Registrar"
        loading={SaveDwelling.loading || SavedPhotos.isSaving}
        onConfirm={confirmCreate}
        onCancel={() => setPending(null)}
      />
    </>
  );
}
