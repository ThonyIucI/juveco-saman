import { Button } from "@juveco/ui/components/button";
import { Label } from "@juveco/ui/components/label";
import { Textarea } from "@juveco/ui/components/textarea";
import { cn } from "@juveco/ui/lib/utils";
import {
  DEFAULT_DWELLING_STATUS,
  DWELLING_ADDRESS_MAX_LENGTH,
  DWELLING_FLOOR_MATERIAL_OTHER_REQUIRED_MESSAGE,
  DWELLING_METER_HELP,
  DWELLING_METER_MAX_LENGTH,
  DWELLING_METER_SHORT_MESSAGE,
  DWELLING_NEIGHBORHOOD_REQUIRED_MESSAGE,
  DWELLING_ROOF_MATERIAL_OTHER_REQUIRED_MESSAGE,
  DWELLING_TEXT_MAX_LENGTH,
  DWELLING_WALL_MATERIAL_OTHER_REQUIRED_MESSAGE,
  DWELLING_WATER_SOURCE_OTHER_REQUIRED_MESSAGE,
  EDwellingStatus,
  EFloorMaterial,
  ERoofMaterial,
  EWallMaterial,
  EWaterSource,
  type IDwellingDetailResource,
  type IDwellingInput,
  type IDwellingResource,
  isDwellingStatus,
  isFloorMaterial,
  isRoofMaterial,
  isWallMaterial,
  isMeterNumberTooShort,
  isWaterSource,
  meterAlreadyUsedMessage,
} from "@juveco/shared/dwellings";
import { type TPopulatedCenterId, wholeCenterZoneOf } from "@juveco/shared/neighborhoods";
import { PHOTOS_MAX } from "@juveco/shared/photos";
import { EUserRole } from "@juveco/shared/roles";
import { useForm, useStore } from "@tanstack/react-form";
import { ChevronLeft, ChevronRight, TriangleAlert, Zap } from "lucide-react";
import { useEffect, useState } from "react";

import ButtonGroup from "@/common/components/button-group";
import ConfirmModal from "@/common/components/confirm-modal";
import FieldError from "@/common/components/field-error";
import FormSubmitButtons from "@/common/components/form-submit-buttons";
import InfoTip from "@/common/components/info-tip";
import Modal from "@/common/components/modal";
import PhotoGrid from "@/common/components/photo-grid";
import PlaceFields from "@/common/components/place-fields";
import Select from "@/common/components/select";
import Stepper from "@/common/components/stepper";
import TextField from "@/common/components/text-field";
import type { ICoordinates } from "@/common/hooks/use-current-position";
import { useSessionRole } from "@/common/hooks/use-session-role";
import { useLocalPhotos } from "@/common/hooks/use-local-photos";
import DwellingPhotoManager, { type IPhotoController } from "@/modules/dwellings/components/dwelling-photo-manager";
import MaterialField from "@/modules/dwellings/components/material-field";
import NoElectricityField from "@/modules/dwellings/components/no-electricity-field";
import { useDwellingPhotos } from "@/modules/dwellings/hooks/use-dwelling-photos";
import { useFindMeterMatches } from "@/modules/dwellings/hooks/use-find-meter-matches";
import { useGetNextDwellingCode } from "@/modules/dwellings/hooks/use-get-next-dwelling-code";
import { useSaveDwelling } from "@/modules/dwellings/hooks/use-save-dwelling";
import {
  ADDRESS_HELP,
  FLOOR_MATERIAL_HELP,
  FLOOR_MATERIAL_OPTIONS,
  OWNERSHIP_OPTIONS,
  ROOF_MATERIAL_HELP,
  ROOF_MATERIAL_OPTIONS,
  STATUS_OPTIONS,
  type TOwnership,
  WALL_MATERIAL_HELP,
  WALL_MATERIAL_OPTIONS,
  WATER_SOURCE_HELP,
  WATER_SOURCE_OPTIONS,
  isOwnedOf,
  ownershipOf,
} from "@/modules/dwellings/utils/dwelling-options";

import DwellingLocationStep from "./dwelling-location-step";

const FORM_ID = "dwelling-form";
/* Se espera a que deje de escribir antes de preguntarle al servidor por el medidor. */
const METER_MATCH_DEBOUNCE_MS = 400;
/* Botón de solo chevron en celular; el nombre queda en `aria-label` para el lector de pantalla. */
const COMPACT_NAV_CLASS = "max-sm:flex-none! max-sm:px-3";
const COMPACT_NAV_TEXT_CLASS = "hidden sm:inline";

const OWNERSHIP_LABEL_ID = "dwelling-ownership-label";

interface IDwellingFormValues {
  neighborhoodId: string;
  meterNumber: string;
  hasElectricity: boolean;
  waterSource: EWaterSource | "";
  waterSourceOther: string;
  status: EDwellingStatus;
  wallMaterial: EWallMaterial | "";
  wallMaterialOther: string;
  roofMaterial: ERoofMaterial | "";
  roofMaterialOther: string;
  floorMaterial: EFloorMaterial | "";
  floorMaterialOther: string;
  ownership: TOwnership;
  address: string;
  position: ICoordinates | null;
  note: string;
}

type TFieldName = keyof IDwellingFormValues;

/* Los campos de cada paso: «Siguiente» valida solo los del paso actual. */
const STEPS: readonly { title: string; fields: readonly TFieldName[] }[] = [
  {
    title: "Vivienda",
    fields: [
      "neighborhoodId",
      "meterNumber",
      "hasElectricity",
      "status",
      "ownership",
      "wallMaterial",
      "wallMaterialOther",
      "roofMaterial",
      "roofMaterialOther",
      "floorMaterial",
      "floorMaterialOther",
      "waterSource",
      "waterSourceOther",
    ],
  },
  { title: "Ubicación", fields: ["address", "position"] },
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
  /* Una solicitud de antes del campo (2026-12-08) no lo trae: con luz. */
  hasElectricity: dwelling?.hasElectricity ?? true,
  waterSource: dwelling?.waterSource ?? "",
  waterSourceOther: dwelling?.waterSourceOther ?? "",
  status: dwelling?.status ?? DEFAULT_DWELLING_STATUS,
  wallMaterial: dwelling?.wallMaterial ?? "",
  wallMaterialOther: dwelling?.wallMaterialOther ?? "",
  roofMaterial: dwelling?.roofMaterial ?? "",
  roofMaterialOther: dwelling?.roofMaterialOther ?? "",
  floorMaterial: dwelling?.floorMaterial ?? "",
  floorMaterialOther: dwelling?.floorMaterialOther ?? "",
  ownership: ownershipOf(dwelling?.isOwned),
  address: dwelling?.address ?? "",
  position:
    dwelling && dwelling.latitude !== null && dwelling.longitude !== null
      ? { latitude: dwelling.latitude, longitude: dwelling.longitude }
      : null,
  note: dwelling?.note ?? "",
});

const toPayload = (value: IDwellingFormValues): IDwellingInput => {
  const wall = isWallMaterial(value.wallMaterial) ? value.wallMaterial : null;
  const roof = isRoofMaterial(value.roofMaterial) ? value.roofMaterial : null;
  const floor = isFloorMaterial(value.floorMaterial) ? value.floorMaterial : null;
  const water = isWaterSource(value.waterSource) ? value.waterSource : null;
  return {
    meterNumber: value.hasElectricity ? value.meterNumber.trim() || null : null,
    hasElectricity: value.hasElectricity,
    waterSource: water,
    waterSourceOther: water === EWaterSource.OTHER ? value.waterSourceOther.trim() || null : null,
    address: value.address.trim() || null,
    latitude: value.position?.latitude ?? null,
    longitude: value.position?.longitude ?? null,
    status: isDwellingStatus(value.status) ? value.status : DEFAULT_DWELLING_STATUS,
    wallMaterial: wall,
    wallMaterialOther: wall === EWallMaterial.OTHER ? value.wallMaterialOther.trim() || null : null,
    roofMaterial: roof,
    roofMaterialOther: roof === ERoofMaterial.OTHER ? value.roofMaterialOther.trim() || null : null,
    floorMaterial: floor,
    floorMaterialOther: floor === EFloorMaterial.OTHER ? value.floorMaterialOther.trim() || null : null,
    isOwned: isOwnedOf(value.ownership),
    note: value.note.trim() || null,
  };
};

/* El texto de «Otro» se pide solo con ese material elegido. */
const otherRequired = (material: string, text: string, message: string) =>
  material === "OTHER" && text.trim() === "" ? { message } : undefined;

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
  /** Sin vivienda: alta. Con vivienda: edición (el barrio solo lo cambia el superadmin). */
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
  /* Corregir un barrio mal llenado (Thony, 2026-12-01): cambia el código, por eso solo el superadmin. */
  const canMovePlace = useSessionRole() === EUserRole.SUPERADMIN;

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
        const isMoved = canMovePlace && value.neighborhoodId !== dwelling.neighborhood.id;
        const saved = await SaveDwelling.update(
          dwelling.id,
          isMoved ? { ...payload, neighborhoodId: value.neighborhoodId } : payload,
        );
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
  const hasElectricity = useStore(form.store, (state) => state.values.hasElectricity);
  const position = useStore(form.store, (state) => state.values.position);
  const trimmedMeter = meterNumber.trim();
  /* Una vivienda guardada que el superadmin pasa a otro barrio: recibe otro código. */
  const isMoving = Boolean(dwelling) && canMovePlace && neighborhoodId !== dwelling?.neighborhood.id;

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

  /* El código que le tocará, ya al elegir el barrio: al crear, o al pasarla a otro barrio. */
  const isCodeShown = !isEdit || isMoving;
  useEffect(() => {
    if (!open || !isCodeShown || !neighborhoodId) {
      NextCode.clear();
      return;
    }
    const controller = new AbortController();
    NextCode.handler(neighborhoodId, controller.signal);
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, isCodeShown, neighborhoodId]);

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
    ? pending.payload.meterNumber || !pending.payload.hasElectricity
      ? `Se le asignará el código ${pending.code}.`
      : `Esta vivienda no tiene medidor. Se le asignará el código ${pending.code}.`
    : undefined;

  const isLastStep = step === LAST_STEP;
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
                onSubmit: ({ value }) => (!value ? { message: DWELLING_NEIGHBORHOOD_REQUIRED_MESSAGE } : undefined),
              }}
            >
              {(field) => (
                <>
                  {/*
                    Al editar, el pueblo y el barrio quedan bloqueados (el código lleva sus iniciales),
                    salvo para el superadmin, que corrige uno mal llenado. En una solicitud se cambian
                    libres: aún no tiene código.
                  */}
                  <PlaceFields
                    id={field.name}
                    defaultPopulatedCenterId={isEdit ? undefined : (populatedCenterId ?? undefined)}
                    isDisabled={Boolean(dwelling) && !canMovePlace}
                    value={field.state.value}
                    errors={field.state.meta.errors}
                    onBlur={field.handleBlur}
                    onChange={field.handleChange}
                  />
                  {isMoving && NextCode.code && (
                    <p role="status" className="flex items-start gap-1.5 text-sm font-medium text-yellow sm:col-span-2">
                      <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
                      {`Su código pasará de ${dwelling?.code} a ${NextCode.code}. Con el anterior ya no se encuentra.`}
                    </p>
                  )}
                  {!isEdit && NextCode.code && (
                    <p className="text-sm text-muted-foreground sm:col-span-2">
                      Se le asignará <span className="font-mono font-semibold text-foreground">{NextCode.code}</span>
                    </p>
                  )}
                </>
              )}
            </form.Field>

            <form.Field
              name="meterNumber"
              validators={{
                /* Sin luz propia el medidor no se manda: no hay nada que revisar. */
                onSubmit: ({ value, fieldApi }) =>
                  fieldApi.form.getFieldValue("hasElectricity") && isMeterNumberTooShort(value)
                    ? { message: DWELLING_METER_SHORT_MESSAGE }
                    : undefined,
              }}
            >
              {(field) => (
                <div className="space-y-2">
                  <TextField
                    id={field.name}
                    label="Número de medidor"
                    isOptional
                    labelAction={<InfoTip label="Ayuda sobre el número de medidor">{DWELLING_METER_HELP}</InfoTip>}
                    icon={Zap}
                    inputMode="numeric"
                    autoComplete="off"
                    maxLength={DWELLING_METER_MAX_LENGTH}
                    placeholder={hasElectricity ? "Ingresa el número de medidor" : "Sin luz propia"}
                    disabled={!hasElectricity}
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

            {/* Al lado del medidor: sin luz propia, el medidor se vacía (Thony, 2026-12-08). */}
            <form.Field name="hasElectricity">
              {(field) => (
                <NoElectricityField
                  id={field.name}
                  hasElectricity={field.state.value}
                  onChange={(value) => {
                    field.handleChange(value);
                    if (!value) {
                      form.setFieldValue("meterNumber", "");
                    }
                  }}
                />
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

            <form.Field name="ownership">
              {(field) => (
                <div className="space-y-2">
                  <Label id={OWNERSHIP_LABEL_ID} isOptional>
                    Vivienda propia
                  </Label>
                  <ButtonGroup
                    labelledBy={OWNERSHIP_LABEL_ID}
                    options={OWNERSHIP_OPTIONS}
                    value={field.state.value}
                    onChange={(value) => field.handleChange(field.state.value === value ? "" : value)}
                  />
                </div>
              )}
            </form.Field>

            {/* Paredes, techo y piso: la lista del INEI y, con «Otro», cuál. */}
            <form.Field name="wallMaterial">
              {(materialField) => (
                <form.Field
                  name="wallMaterialOther"
                  validators={{
                    onSubmit: ({ value, fieldApi }) =>
                      otherRequired(
                        fieldApi.form.getFieldValue("wallMaterial"),
                        value,
                        DWELLING_WALL_MATERIAL_OTHER_REQUIRED_MESSAGE,
                      ),
                  }}
                >
                  {(otherField) => (
                    <MaterialField
                      id={materialField.name}
                      label="Material de las paredes"
                      help={WALL_MATERIAL_HELP}
                      options={WALL_MATERIAL_OPTIONS}
                      isOptional
                      value={materialField.state.value}
                      otherValue={otherField.state.value}
                      otherErrors={otherField.state.meta.errors}
                      onChange={(value) => materialField.handleChange(value as EWallMaterial | "")}
                      onOtherChange={otherField.handleChange}
                    />
                  )}
                </form.Field>
              )}
            </form.Field>

            <form.Field name="roofMaterial">
              {(materialField) => (
                <form.Field
                  name="roofMaterialOther"
                  validators={{
                    onSubmit: ({ value, fieldApi }) =>
                      otherRequired(
                        fieldApi.form.getFieldValue("roofMaterial"),
                        value,
                        DWELLING_ROOF_MATERIAL_OTHER_REQUIRED_MESSAGE,
                      ),
                  }}
                >
                  {(otherField) => (
                    <MaterialField
                      id={materialField.name}
                      label="Material del techo"
                      help={ROOF_MATERIAL_HELP}
                      options={ROOF_MATERIAL_OPTIONS}
                      isOptional
                      value={materialField.state.value}
                      otherValue={otherField.state.value}
                      otherErrors={otherField.state.meta.errors}
                      onChange={(value) => materialField.handleChange(value as ERoofMaterial | "")}
                      onOtherChange={otherField.handleChange}
                    />
                  )}
                </form.Field>
              )}
            </form.Field>

            <form.Field name="floorMaterial">
              {(materialField) => (
                <form.Field
                  name="floorMaterialOther"
                  validators={{
                    onSubmit: ({ value, fieldApi }) =>
                      otherRequired(
                        fieldApi.form.getFieldValue("floorMaterial"),
                        value,
                        DWELLING_FLOOR_MATERIAL_OTHER_REQUIRED_MESSAGE,
                      ),
                  }}
                >
                  {(otherField) => (
                    <MaterialField
                      id={materialField.name}
                      label="Material del piso"
                      help={FLOOR_MATERIAL_HELP}
                      options={FLOOR_MATERIAL_OPTIONS}
                      isOptional
                      value={materialField.state.value}
                      otherValue={otherField.state.value}
                      otherErrors={otherField.state.meta.errors}
                      onChange={(value) => materialField.handleChange(value as EFloorMaterial | "")}
                      onOtherChange={otherField.handleChange}
                    />
                  )}
                </form.Field>
              )}
            </form.Field>

            {/* De dónde sacan el agua (Thony, 2026-12-08): la misma forma que los materiales. */}
            <form.Field name="waterSource">
              {(sourceField) => (
                <form.Field
                  name="waterSourceOther"
                  validators={{
                    onSubmit: ({ value, fieldApi }) =>
                      otherRequired(
                        fieldApi.form.getFieldValue("waterSource"),
                        value,
                        DWELLING_WATER_SOURCE_OTHER_REQUIRED_MESSAGE,
                      ),
                  }}
                >
                  {(otherField) => (
                    <MaterialField
                      id={sourceField.name}
                      label="Agua"
                      help={WATER_SOURCE_HELP}
                      options={WATER_SOURCE_OPTIONS}
                      isOptional
                      placeholder="Elige de dónde sacan el agua"
                      otherLabel="Especifica de dónde sacan el agua"
                      otherPlaceholder="Ingresa de dónde sacan el agua"
                      value={sourceField.state.value}
                      otherValue={otherField.state.value}
                      otherErrors={otherField.state.meta.errors}
                      onChange={(value) => sourceField.handleChange(value as EWaterSource | "")}
                      onOtherChange={otherField.handleChange}
                    />
                  )}
                </form.Field>
              )}
            </form.Field>
          </div>

          {/* Paso 2 · Ubicación. El mapa se monta solo mientras se ve: Leaflet mide su caja al nacer. */}
          <div hidden={step !== LOCATION_STEP} className="space-y-4">
            <form.Field name="address">
              {(field) => (
                <TextField
                  id={field.name}
                  label="Dirección o referencia"
                  labelAction={<InfoTip label="Ayuda sobre la dirección">{ADDRESS_HELP}</InfoTip>}
                  isOptional
                  autoComplete="off"
                  maxLength={DWELLING_ADDRESS_MAX_LENGTH}
                  placeholder="Ingresa la dirección o una referencia"
                  value={field.state.value}
                  errors={field.state.meta.errors}
                  onBlur={field.handleBlur}
                  onValueChange={field.handleChange}
                />
              )}
            </form.Field>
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
