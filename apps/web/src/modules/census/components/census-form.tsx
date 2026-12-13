import { env } from "@juveco/env/web";
import { Button } from "@juveco/ui/components/button";
import { IconButton } from "@juveco/ui/components/icon-button";
import { Label } from "@juveco/ui/components/label";
import { cn } from "@juveco/ui/lib/utils";
import {
  CENSUS_FAMILIES_MAX,
  type ICensusMemberInput,
  type ICensusSubmissionInput,
} from "@juveco/shared/census-submissions";
import {
  DWELLING_ADDRESS_MAX_LENGTH,
  DWELLING_METER_HELP,
  DWELLING_METER_MAX_LENGTH,
  DWELLING_METER_SHORT_MESSAGE,
  EDwellingStatus,
  EFloorMaterial,
  ERoofMaterial,
  EWallMaterial,
  EWaterSource,
  dwellingStatusLabels,
  isMeterNumberTooShort,
} from "@juveco/shared/dwellings";
import {
  POPULATED_CENTERS,
  hasNeighborhoods,
  neighborhoodOf,
  populatedCenterOf,
  selectableNeighborhoodsOf,
  wholeCenterZoneOf,
} from "@juveco/shared/neighborhoods";
import { formatInternationalPhone, phoneError } from "@juveco/shared/phones";
import { PHOTOS_MAX } from "@juveco/shared/photos";
import { ChevronLeft, ChevronRight, CirclePlus, MapPin, Pencil, RotateCcw, Star, Trash2, Zap } from "lucide-react";
import { useEffect, useState } from "react";

import ButtonGroup from "@/common/components/button-group";
import FieldError from "@/common/components/field-error";
import InfoTip from "@/common/components/info-tip";
import PhotoGrid from "@/common/components/photo-grid";
import Stepper from "@/common/components/stepper";
import TextField from "@/common/components/text-field";
import { useLocalPhotos } from "@/common/hooks/use-local-photos";
import { useSessionRole } from "@/common/hooks/use-session-role";
import CensusContactStep from "@/modules/census/components/census-contact-step";
import { toCensusMember } from "@/modules/census/utils/census-members";
import CensusPersonModal, { type ITakenPhone, phoneKeyOf } from "@/modules/census/components/census-person-modal";
import CensusSendModal from "@/modules/census/components/census-send-modal";
import { personNameOf, personRoleOf } from "@/modules/census/components/census-summary";
import ChoiceTiles, { StepHelp } from "@/modules/census/components/choice-tiles";
import { useSubmitCensus } from "@/modules/census/hooks/use-census-submissions";
import {
  type ICensusDraft,
  type IDwellingDraft,
  type IPersonDraft,
  type ISubmitterDraft,
  EMPTY_DRAFT,
  clearDraft,
  familiesOf,
  familyLabelOf,
  hasProgress,
  loadDraft,
  loadSubmitter,
  saveDraft,
  saveSubmitter,
} from "@/modules/census/utils/census-draft";
import DwellingLocationStep from "@/modules/dwellings/components/dwelling-location-step";
import MaterialField from "@/modules/dwellings/components/material-field";
import NoElectricityField from "@/modules/dwellings/components/no-electricity-field";
import {
  ADDRESS_HELP,
  FLOOR_MATERIAL_HELP,
  FLOOR_MATERIAL_OPTIONS,
  OWNERSHIP_OPTIONS,
  ROOF_MATERIAL_HELP,
  ROOF_MATERIAL_OPTIONS,
  WALL_MATERIAL_HELP,
  WALL_MATERIAL_OPTIONS,
  WATER_SOURCE_HELP,
  WATER_SOURCE_OPTIONS,
  isOwnedOf,
} from "@/modules/dwellings/utils/dwelling-options";
import { STATUS_SELECTED_CLASS } from "@/modules/dwellings/utils/dwelling-status-styles";
import type { TMemberPersonValues } from "@/modules/dwellings/utils/member-form";
import { SITE } from "@/modules/public/data/site";

/* El paso 0 (elegir el barrio) es la portada: el stepper aparece recién desde «Vivienda». */
const STEPS = [
  { title: "Vivienda" },
  { title: "Ubicación" },
  { title: "Personas" },
  { title: "Fotos" },
  { title: "Enviar" },
] as const;
const BARRIO_STEP = 0;
const DWELLING_STEP = 1;
const LOCATION_STEP = 2;
const PEOPLE_STEP = 3;
const PHOTOS_STEP = 4;
const LAST_STEP = STEPS.length;

const OTHER_MATERIAL = "OTHER";
const POPULATED_CENTER_OPTIONS = POPULATED_CENTERS.map((center) => ({ value: center.id as string, label: center.name }));

const neighborhoodOptionsOf = (populatedCenterId: string) =>
  selectableNeighborhoodsOf(populatedCenterId).map((neighborhood) => ({ value: neighborhood.id, label: neighborhood.name }));

type TErrors = Partial<Record<string, string>>;

const errorsOf = (message: string | undefined) => (message ? [{ message }] : []);

/*
  Clave de cada persona de la lista. No `crypto.randomUUID()`: el navegador solo lo da en páginas
  https, y en http (el celular por la IP de la red) tumbaba la página al agregar a alguien.
*/
const newPersonKey = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
const scrollToTop = () => window.scrollTo({ top: 0, behavior: "smooth" });

interface ICensusFormProps {
  /** Después de enviar: la pantalla de gracias. */
  onSent: () => void;
}

/**
 * Formulario público de empadronamiento: cualquiera lo llena sin cuenta (voluntarios o las mismas
 * familias), pensado para el celular y para gente que no maneja bien la tecnología.
 * - Portada: título, para qué sirve y el centro poblado; en Samán, también el barrio. Tocar el
 *   pueblo (o el barrio en Samán) ya pasa al siguiente paso.
 * - Luego, con el stepper arriba: Vivienda → Ubicación → Personas → Enviar.
 * - El avance se guarda solo en el aparato (si se recarga o se va la señal, se sigue).
 * - Antes de enviar: ver un resumen o enviar directamente. Queda pendiente hasta que un admin lo revisa.
 */
export default function CensusForm({ onSent }: ICensusFormProps) {
  const SubmitCensus = useSubmitCensus();
  const isSignedIn = useSessionRole() !== null;
  const siteKey = env.VITE_TURNSTILE_SITE_KEY;
  const [initialDraft] = useState(() => loadDraft());
  const [draft, setDraft] = useState<ICensusDraft>(initialDraft ?? EMPTY_DRAFT);
  /* Volvió con algo a medias: entra directo al paso donde quedó, con un aviso. */
  const [isRestored, setIsRestored] = useState(
    () => initialDraft !== null && hasProgress(initialDraft) && initialDraft.step > BARRIO_STEP,
  );
  const [submitter, setSubmitter] = useState<ISubmitterDraft>(() => loadSubmitter());
  const [editing, setEditing] = useState<IPersonDraft | null>(null);
  const [targetFamily, setTargetFamily] = useState(0);
  const [isPersonModalOpen, setIsPersonModalOpen] = useState(false);
  const [isSendModalOpen, setIsSendModalOpen] = useState(false);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [errors, setErrors] = useState<TErrors>({});
  /* El pueblo elegido en la portada; con barrios (Samán), se espera a que toque el barrio. */
  const [populatedCenterId, setPopulatedCenterId] = useState(
    () => populatedCenterOf(initialDraft?.dwelling.neighborhoodId ?? null)?.id ?? "",
  );
  /* Las fotos quedan en el celular (IndexedDB) como el resto del borrador; se borran al enviar. */
  const Photos = useLocalPhotos({ isPersisted: true });

  const { step, dwelling, people, contactName, contactPhone } = draft;

  useEffect(() => saveDraft(draft), [draft]);
  useEffect(() => saveSubmitter(submitter), [submitter]);

  const patchDraft = (patch: Partial<ICensusDraft>) => setDraft((current) => ({ ...current, ...patch }));
  const patchDwelling = (patch: Partial<IDwellingDraft>) =>
    setDraft((current) => ({ ...current, dwelling: { ...current.dwelling, ...patch } }));
  /* Al moverse de paso, el aviso de «seguimos donde te quedaste» ya cumplió. */
  const setStep = (next: number) => {
    patchDraft({ step: next });
    setIsRestored(false);
  };
  const clearError = (name: string) => setErrors((current) => ({ ...current, [name]: undefined }));

  /* El contacto alternativo es del jefe(a) de la primera familia. */
  const firstFamily = people.filter((person) => person.family === 0);
  const head = firstFamily.find((person) => person.values.isHead)?.values ?? firstFamily[0]?.values;
  const families = familiesOf(people);
  const lastFamily = families[families.length - 1];
  /* Otra familia solo cuando la última ya tiene a alguien (no se apilan familias vacías). */
  const canAddFamily = families.length < CENSUS_FAMILIES_MAX && (lastFamily?.people.length ?? 0) > 0;
  const isContactAsked = head !== undefined && head.phone.number.trim() === "";
  /* Los celulares de las demás personas (no de la que se corrige): no se pueden repetir. */
  const takenPhones: ITakenPhone[] = people
    .filter((person) => person.key !== editing?.key && person.values.phone.number.trim() !== "")
    .map((person) => ({ phone: phoneKeyOf(person.values.phone), name: personNameOf(person) }));
  const neighborhood = neighborhoodOf(dwelling.neighborhoodId);
  const submitterNumber = submitter.phone.number.trim();
  const submitterLabel = isSignedIn
    ? null
    : `${submitter.name.trim()}\n${formatInternationalPhone(submitter.phone.countryPrefix, submitterNumber)}`;

  /* Lo que falta en cada paso, con un mensaje claro bajo el campo. */
  const stepErrors = (index: number): TErrors => {
    if (index === DWELLING_STEP) {
      const otherMissing = (material: string, other: string, message: string) =>
        material === OTHER_MATERIAL && !other.trim() ? message : undefined;
      return {
        meterNumber:
          dwelling.hasElectricity && isMeterNumberTooShort(dwelling.meterNumber) ? DWELLING_METER_SHORT_MESSAGE : undefined,
        ownership: dwelling.ownership ? undefined : "Elige si la vivienda es propia.",
        wallMaterial: dwelling.wallMaterial ? undefined : "Elige de qué material son las paredes.",
        wallMaterialOther: otherMissing(
          dwelling.wallMaterial,
          dwelling.wallMaterialOther,
          "Escribe de qué material son las paredes.",
        ),
        roofMaterial: dwelling.roofMaterial ? undefined : "Elige de qué material es el techo.",
        roofMaterialOther: otherMissing(dwelling.roofMaterial, dwelling.roofMaterialOther, "Escribe de qué material es el techo."),
        floorMaterial: dwelling.floorMaterial ? undefined : "Elige de qué material es el piso.",
        floorMaterialOther: otherMissing(
          dwelling.floorMaterial,
          dwelling.floorMaterialOther,
          "Escribe de qué material es el piso.",
        ),
        waterSource: dwelling.waterSource ? undefined : "Elige de dónde sacan el agua.",
        waterSourceOther: otherMissing(
          dwelling.waterSource,
          dwelling.waterSourceOther,
          "Escribe de dónde sacan el agua.",
        ),
      };
    }
    if (index === PEOPLE_STEP) {
      return { people: people.length > 0 ? undefined : "Agrega al menos a una persona que viva en la casa." };
    }
    if (index === LAST_STEP) {
      const contactNumber = contactPhone.number.trim();
      return {
        submitterPhone: isSignedIn
          ? undefined
          : !submitterNumber
            ? "Escribe tu celular, por si hay que llamarte."
            : (phoneError(submitter.phone.countryPrefix, submitterNumber) ?? undefined),
        submitterName: isSignedIn || submitter.name.trim() ? undefined : "Escribe tu nombre.",
        contactPhone:
          isContactAsked && contactNumber ? (phoneError(contactPhone.countryPrefix, contactNumber) ?? undefined) : undefined,
        contactName: isContactAsked && contactNumber && !contactName.trim() ? "Escribe de quién es ese número." : undefined,
        captcha: siteKey && !isSignedIn && !captchaToken ? "Espera a que se verifique que no eres un robot." : undefined,
      };
    }
    return {};
  };

  const checkStep = (index: number): boolean => {
    const found = stepErrors(index);
    setErrors(found);
    return Object.values(found).every((message) => !message);
  };

  const goNext = () => {
    if (!checkStep(step)) {
      return;
    }
    if (step === LAST_STEP) {
      setIsSendModalOpen(true);
      return;
    }
    setStep(step + 1);
    scrollToTop();
  };

  const goBack = () => {
    setErrors({});
    setStep(Math.max(BARRIO_STEP, step - 1));
  };

  /* Los pasos ya hechos se pueden tocar para volver; hacia adelante, solo con «Siguiente». */
  const goToStepperStep = (index: number) => {
    const target = index + 1;
    if (target < step) {
      setErrors({});
      setStep(target);
    }
  };

  /* Tocar un barrio ya avanza: no hace falta buscar el botón «Siguiente». */
  const chooseNeighborhood = (neighborhoodId: string) => {
    setDraft((current) => ({ ...current, step: DWELLING_STEP, dwelling: { ...current.dwelling, neighborhoodId } }));
    setIsRestored(false);
    scrollToTop();
  };

  /* Un pueblo sin barrios avanza de una vez con su zona; Samán muestra sus barrios debajo. */
  const choosePopulatedCenter = (centerId: string) => {
    setPopulatedCenterId(centerId);
    const zone = hasNeighborhoods(centerId) ? null : wholeCenterZoneOf(centerId);
    if (zone) {
      chooseNeighborhood(zone.id);
    }
  };

  const startOver = () => {
    setPopulatedCenterId("");
    clearDraft();
    Photos.clear();
    setDraft(EMPTY_DRAFT);
    setIsRestored(false);
    setErrors({});
  };

  /* `family`: a qué familia se agrega la persona nueva (al corregir, se queda en la suya). */
  const openPersonModal = (person: IPersonDraft | null, family: number) => {
    setEditing(person);
    setTargetFamily(person?.family ?? family);
    setIsPersonModalOpen(true);
  };

  /* Un solo jefe(a) por familia: si se marca a otra persona de la misma familia, la anterior deja de serlo. */
  const savePerson = (values: TMemberPersonValues) => {
    setDraft((current) => {
      const cleared = values.isHead
        ? current.people.map((person) =>
            person.family === targetFamily ? { ...person, values: { ...person.values, isHead: false } } : person,
          )
        : current.people;
      const nextPeople = editing
        ? cleared.map((person) => (person.key === editing.key ? { ...person, values } : person))
        : [...cleared, { key: newPersonKey(), values, family: targetFamily }];
      return { ...current, people: nextPeople };
    });
    clearError("people");
  };

  const removePerson = (removed: IPersonDraft) =>
    setDraft((current) => {
      const remaining = current.people.filter((person) => person.key !== removed.key);
      /* Si se quitó al jefe(a), el primero que queda de su familia pasa a serlo. */
      const familyPeople = remaining.filter((person) => person.family === removed.family);
      const hasHead = familyPeople.some((person) => person.values.isHead);
      const newHeadKey = hasHead ? null : familyPeople[0]?.key;
      const nextPeople = remaining.map((person) =>
        person.key === newHeadKey ? { ...person, values: { ...person.values, isHead: true } } : person,
      );
      return { ...current, people: nextPeople };
    });

  const toMember = ({ values, family }: IPersonDraft): ICensusMemberInput =>
    toCensusMember(values, family, dwelling.neighborhoodId);

  const submit = async () => {
    const contactNumber = contactPhone.number.trim();
    const payload: ICensusSubmissionInput = {
      dwelling: {
        neighborhoodId: dwelling.neighborhoodId,
        meterNumber: dwelling.hasElectricity ? dwelling.meterNumber.trim() || null : null,
        hasElectricity: dwelling.hasElectricity,
        waterSource: dwelling.waterSource || null,
        waterSourceOther: dwelling.waterSource === EWaterSource.OTHER ? dwelling.waterSourceOther.trim() : null,
        address: dwelling.address.trim() || null,
        latitude: dwelling.position?.latitude ?? null,
        longitude: dwelling.position?.longitude ?? null,
        status: dwelling.status,
        wallMaterial: dwelling.wallMaterial || null,
        wallMaterialOther: dwelling.wallMaterial === EWallMaterial.OTHER ? dwelling.wallMaterialOther.trim() : null,
        roofMaterial: dwelling.roofMaterial || null,
        roofMaterialOther: dwelling.roofMaterial === ERoofMaterial.OTHER ? dwelling.roofMaterialOther.trim() : null,
        floorMaterial: dwelling.floorMaterial || null,
        floorMaterialOther: dwelling.floorMaterial === EFloorMaterial.OTHER ? dwelling.floorMaterialOther.trim() : null,
        isOwned: isOwnedOf(dwelling.ownership),
        note: dwelling.note.trim() || null,
      },
      members: people.map(toMember),
      contact:
        isContactAsked && contactNumber
          ? { name: contactName.trim(), phone: { countryPrefix: contactPhone.countryPrefix, number: contactNumber } }
          : null,
      submitter: isSignedIn
        ? null
        : { name: submitter.name.trim(), phone: { countryPrefix: submitter.phone.countryPrefix, number: submitterNumber } },
      captchaToken: captchaToken ?? undefined,
    };
    const result = await SubmitCensus.handler(
      payload,
      Photos.photos.map((photo) => photo.blob),
    );
    if (result) {
      setIsSendModalOpen(false);
      clearDraft();
      Photos.clear();
      onSent();
    }
  };

  /* Portada: título, para qué sirve, el pueblo y, en Samán, el barrio. Nada más, para que entre en el celular. */
  if (step === BARRIO_STEP) {
    const isBarrioAsked = populatedCenterId !== "" && hasNeighborhoods(populatedCenterId);
    return (
      <div className="space-y-5">
        <div>
          <h1 className="font-heading text-2xl font-bold text-foreground">Empadronamiento de viviendas</h1>
          <p className="mt-1 text-base text-muted-foreground">
            Registra tu casa y a las personas que viven en ella para aplicar a ayudas que pueda brindar el gobierno. Toma unos 5 minutos.
          </p>
        </div>
        <div className="space-y-2">
          <Label id="census-populated-center" className="text-base">
            ¿En qué centro poblado está la casa?
          </Label>
          <ChoiceTiles
            labelledBy="census-populated-center"
            options={POPULATED_CENTER_OPTIONS}
            value={populatedCenterId}
            onChange={choosePopulatedCenter}
          />
        </div>
        {isBarrioAsked && (
          <div className="space-y-2">
            <Label id="census-neighborhood" className="text-base">
              ¿En qué barrio?
            </Label>
            <ChoiceTiles
              labelledBy="census-neighborhood"
              options={neighborhoodOptionsOf(populatedCenterId)}
              value={dwelling.neighborhoodId}
              onChange={chooseNeighborhood}
            />
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <Stepper steps={STEPS} current={step - 1} onStepClick={goToStepperStep} />

      {isRestored && <RestoredNotice onStartOver={startOver} />}

      <div className="rounded-sm border border-border bg-card p-4 md:p-6">
        <h2 className="mb-3 font-heading text-lg font-semibold text-foreground">{STEPS[step - 1]?.title}</h2>

        {step === DWELLING_STEP && (
          <div className="space-y-5">
            <StepHelp>¿Después de las lluvias recientes, en qué estado quedó tu vivienda? Elige también si es propia, de qué material son las paredes, el techo y el piso, y de dónde sacan el agua. El medidor, si no lo sabes, déjalo vacío.</StepHelp>

            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <MapPin aria-hidden className="size-4 text-primary" />
              {neighborhood?.isWholeCenter ? "Centro poblado" : "Barrio"}{" "}
              <span className="font-semibold text-foreground">{neighborhood?.name}</span>
              <button
                type="button"
                onClick={() => setStep(BARRIO_STEP)}
                className="cursor-pointer font-medium text-primary underline underline-offset-2"
              >
                Cambiar
              </button>
            </p>

            <div className="space-y-2">
              <Label id="census-status">¿Cómo quedó la vivienda?</Label>
              <ChoiceTiles
                labelledBy="census-status"
                columns="sm:grid-cols-4"
                options={Object.values(EDwellingStatus).map((status) => ({ value: status, label: dwellingStatusLabels[status] }))}
                value={dwelling.status}
                onChange={(status) => patchDwelling({ status })}
                selectedClass={(status) => STATUS_SELECTED_CLASS[status]}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <TextField
                  id="census-meter"
                  label="Número de medidor de luz"
                  isOptional
                  icon={Zap}
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength={DWELLING_METER_MAX_LENGTH}
                  placeholder={dwelling.hasElectricity ? "Ingresa el número del medidor" : "Sin luz propia"}
                  disabled={!dwelling.hasElectricity}
                  value={dwelling.meterNumber}
                  errors={errorsOf(errors.meterNumber)}
                  onValueChange={(meterNumber) => {
                    patchDwelling({ meterNumber });
                    clearError("meterNumber");
                  }}
                />
                {/* Con error, el mensaje ya dice dónde buscarlo: la ayuda se repetiría. */}
                {!errors.meterNumber && <p className="text-xs text-muted-foreground">{DWELLING_METER_HELP}</p>}
              </div>

              {/* Al lado del medidor: sin luz propia no hay medidor que escribir. */}
              <NoElectricityField
                id="census-no-electricity"
                hasElectricity={dwelling.hasElectricity}
                onChange={(hasElectricity) =>
                  {
                    patchDwelling(hasElectricity ? { hasElectricity } : { hasElectricity, meterNumber: "" });
                    clearError("meterNumber");
                  }
                }
              />

              <div className="space-y-2">
                <Label id="census-ownership">¿La vivienda es propia?</Label>
                <ButtonGroup
                  labelledBy="census-ownership"
                  options={OWNERSHIP_OPTIONS}
                  value={dwelling.ownership}
                  onChange={(ownership) => {
                    patchDwelling({ ownership });
                    clearError("ownership");
                  }}
                />
                <FieldError errors={errorsOf(errors.ownership)} />
              </div>

              <MaterialField
                id="census-wall-material"
                label="Material de las paredes"
                help={WALL_MATERIAL_HELP}
                options={WALL_MATERIAL_OPTIONS}
                value={dwelling.wallMaterial}
                otherValue={dwelling.wallMaterialOther}
                errors={errorsOf(errors.wallMaterial)}
                otherErrors={errorsOf(errors.wallMaterialOther)}
                onChange={(value) => {
                  patchDwelling({ wallMaterial: value as EWallMaterial | "" });
                  clearError("wallMaterial");
                }}
                onOtherChange={(wallMaterialOther) => patchDwelling({ wallMaterialOther })}
              />

              <MaterialField
                id="census-roof-material"
                label="Material del techo"
                help={ROOF_MATERIAL_HELP}
                options={ROOF_MATERIAL_OPTIONS}
                value={dwelling.roofMaterial}
                otherValue={dwelling.roofMaterialOther}
                errors={errorsOf(errors.roofMaterial)}
                otherErrors={errorsOf(errors.roofMaterialOther)}
                onChange={(value) => {
                  patchDwelling({ roofMaterial: value as ERoofMaterial | "" });
                  clearError("roofMaterial");
                }}
                onOtherChange={(roofMaterialOther) => patchDwelling({ roofMaterialOther })}
              />

              <MaterialField
                id="census-floor-material"
                label="Material del piso"
                help={FLOOR_MATERIAL_HELP}
                options={FLOOR_MATERIAL_OPTIONS}
                value={dwelling.floorMaterial}
                otherValue={dwelling.floorMaterialOther}
                errors={errorsOf(errors.floorMaterial)}
                otherErrors={errorsOf(errors.floorMaterialOther)}
                onChange={(value) => {
                  patchDwelling({ floorMaterial: value as EFloorMaterial | "" });
                  clearError("floorMaterial");
                }}
                onOtherChange={(floorMaterialOther) => patchDwelling({ floorMaterialOther })}
              />

              <MaterialField
                id="census-water-source"
                label="Agua"
                help={WATER_SOURCE_HELP}
                options={WATER_SOURCE_OPTIONS}
                placeholder="Elige de dónde sacan el agua"
                otherLabel="Especifica de dónde sacan el agua"
                otherPlaceholder="Ingresa de dónde sacan el agua"
                value={dwelling.waterSource}
                otherValue={dwelling.waterSourceOther}
                errors={errorsOf(errors.waterSource)}
                otherErrors={errorsOf(errors.waterSourceOther)}
                onChange={(value) => {
                  patchDwelling({ waterSource: value as EWaterSource | "" });
                  clearError("waterSource");
                }}
                onOtherChange={(waterSourceOther) => patchDwelling({ waterSourceOther })}
              />
            </div>
          </div>
        )}

        {step === LOCATION_STEP && (
          <div>
            <StepHelp>
              Si no es la casa, arrastra el pin o toca el mapa donde queda. 
            </StepHelp>
            <div className="mb-4">
              <TextField
                id="census-address"
                label="Dirección o referencia"
                labelAction={<InfoTip label="Ayuda sobre la dirección">{ADDRESS_HELP}</InfoTip>}
                isOptional
                autoComplete="off"
                maxLength={DWELLING_ADDRESS_MAX_LENGTH}
                placeholder="Ingresa la dirección o una referencia"
                value={dwelling.address}
                errors={[]}
                onValueChange={(address) => patchDwelling({ address })}
              />
            </div>
            <DwellingLocationStep
              position={dwelling.position}
              neighborhoodId={dwelling.neighborhoodId || null}
              onChange={(position) => patchDwelling({ position })}
              locateLabel="Ubicarme"
            />
          </div>
        )}

        {step === PEOPLE_STEP && (
          <div>
            <StepHelp>
              Agrega a todas las personas que viven en la casa, empezando por el jefe o jefa de hogar. Bebés y niños
              también cuentan.
            </StepHelp>

            {/*
              Una sola lista. Con una familia, plana; con dos o más, cada familia empieza con una línea y
              su nombre (nada de cajas dentro de cajas). Cada familia trae su fila «⊕ Agregar persona».
            */}
            <div className="overflow-hidden rounded-sm border border-border">
              {families.map(({ family, people: familyPeople }, position) => (
                <section key={family} className={cn(position > 0 && "border-t-2 border-border")}>
                  {families.length > 1 && (
                    <p className="px-4 pt-3 pb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                      {familyLabelOf(familyPeople, position)}
                    </p>
                  )}
                  <ul className="divide-y divide-border">
                    {familyPeople.map((person) => (
                      <li key={person.key} className="flex items-center gap-3 px-4 py-2.5">
                        <div className="min-w-0 flex-1">
                          <p className="flex min-w-0 items-center gap-1.5">
                            <span className="truncate font-semibold text-foreground">{personNameOf(person)}</span>
                            {person.values.isHead && (
                              <Star aria-label="Jefe(a) de hogar" className="size-4 shrink-0 fill-primary text-primary" />
                            )}
                          </p>
                          {/* Cada dato con su etiqueta, no pegados con un punto. */}
                          <dl className="mt-0.5 flex flex-wrap gap-x-4 gap-y-0.5 text-sm">
                            <div className="flex min-w-0 gap-1.5">
                              <dt className="text-muted-foreground">Parentesco</dt>
                              <dd className="truncate font-medium text-foreground">{personRoleOf(person)}</dd>
                            </div>
                            <div className="flex gap-1.5">
                              <dt className="text-muted-foreground">DNI</dt>
                              <dd className="font-medium text-foreground tabular-nums">
                                {person.values.documentNumber || "Sin DNI"}
                              </dd>
                            </div>
                          </dl>
                        </div>
                        <IconButton label="Corregir" isBordered onClick={() => openPersonModal(person, family)}>
                          <Pencil />
                        </IconButton>
                        <IconButton label="Quitar" tone="destructive" isBordered onClick={() => removePerson(person)}>
                          <Trash2 />
                        </IconButton>
                      </li>
                    ))}
                    <li>
                      <button
                        type="button"
                        onClick={() => openPersonModal(null, family)}
                        className="flex min-h-12 w-full cursor-pointer items-center gap-2 px-4 text-sm font-medium text-muted-foreground transition-colors outline-none hover:bg-muted/50 hover:text-foreground focus-visible:bg-muted"
                      >
                        <CirclePlus aria-hidden className="size-5 text-primary" />
                        {familyPeople.length === 0 ? "Agregar al jefe o jefa de hogar" : "Agregar otra persona"}
                      </button>
                    </li>
                  </ul>
                </section>
              ))}
            </div>
            <FieldError errors={errorsOf(errors.people)} />

            {/* Discreto: casi toda casa tiene una sola familia. La nueva empieza por su jefe(a). */}
            {canAddFamily && (
              <button
                type="button"
                onClick={() => openPersonModal(null, (lastFamily?.family ?? 0) + 1)}
                className="mt-3 cursor-pointer text-sm font-medium text-primary underline underline-offset-2"
              >
                ¿Vive otra familia en esta casa? Agrégala
              </button>
            )}
          </div>
        )}

        {step === PHOTOS_STEP && (
          <div>
            <StepHelp>
              {`Si puedes, toma fotos de la casa: la fachada y los daños que dejaron las lluvias. Hasta ${PHOTOS_MAX}. Es opcional: si no tienes, toca «Siguiente».`}
            </StepHelp>
            <PhotoGrid
              photos={Photos.photos.map((photo) => ({ key: photo.key, src: photo.url }))}
              onAdd={Photos.add}
              onRemove={(photo) => Photos.remove(photo.key)}
              isBusy={Photos.isAdding}
            />
          </div>
        )}

        {step === LAST_STEP && (
          <CensusContactStep
            isSignedIn={isSignedIn}
            submitter={submitter}
            onSubmitterChange={(next) => {
              setSubmitter(next);
              clearError("submitterName");
              clearError("submitterPhone");
            }}
            isContactAsked={isContactAsked}
            contactName={contactName}
            contactPhone={contactPhone}
            onContactNameChange={(value) => patchDraft({ contactName: value })}
            onContactPhoneChange={(value) => patchDraft({ contactPhone: value })}
            note={dwelling.note}
            onNoteChange={(note) => patchDwelling({ note })}
            siteKey={siteKey}
            onCaptchaToken={setCaptchaToken}
            errors={errors}
          />
        )}
      </div>

      {/* Anterior y Siguiente siempre a la vista; en el último paso, «Enviar» abre la confirmación. */}
      <div className="flex gap-2 *:flex-1 sm:justify-end sm:*:flex-none">
        <Button type="button" variant="outline" onClick={goBack}>
          <ChevronLeft />
          Anterior
        </Button>
        <Button type="button" className="min-w-32" onClick={goNext}>
          {step === LAST_STEP ? "Enviar" : "Siguiente"}
          <ChevronRight />
        </Button>
      </div>

      <CensusPersonModal
        open={isPersonModalOpen}
        initialValues={editing?.values ?? null}
        isFirstPerson={!editing && !people.some((person) => person.family === targetFamily)}
        takenPhones={takenPhones}
        onSave={savePerson}
        onClose={() => setIsPersonModalOpen(false)}
      />

      <CensusSendModal
        open={isSendModalOpen}
        draft={draft}
        photoUrls={Photos.photos.map((photo) => photo.url)}
        submitterLabel={submitterLabel}
        isSending={SubmitCensus.loading}
        onSend={submit}
        onClose={() => setIsSendModalOpen(false)}
      />
    </div>
  );
}

/** Al volver con algo a medias (recargó o se fue la señal): sigue ahí, y se puede empezar de cero. */
function RestoredNotice({ onStartOver }: { onStartOver: () => void }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-lg border border-primary/30 bg-primary/5 px-4 py-2.5 text-sm">
      <p className="text-foreground">Seguimos donde te quedaste.</p>
      <button
        type="button"
        onClick={onStartOver}
        className="flex cursor-pointer items-center gap-1.5 font-medium text-primary underline underline-offset-2"
      >
        <RotateCcw aria-hidden className="size-4" />
        Empezar de cero
      </button>
    </div>
  );
}
