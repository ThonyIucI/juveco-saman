import { env } from "@juveco/env/web";
import { Button } from "@juveco/ui/components/button";
import { IconButton } from "@juveco/ui/components/icon-button";
import { Label } from "@juveco/ui/components/label";
import type { ICensusMemberInput, ICensusSubmissionInput } from "@juveco/shared/census-submissions";
import {
  DWELLING_METER_MAX_LENGTH,
  DWELLING_WALL_MATERIAL_OTHER_MAX_LENGTH,
  EDwellingStatus,
  EWallMaterial,
  dwellingStatusLabels,
  wallMaterialLabels,
} from "@juveco/shared/dwellings";
import type { EFamilyRelationship } from "@juveco/shared/families";
import { NEIGHBORHOODS } from "@juveco/shared/neighborhoods";
import { formatInternationalPhone, phoneError } from "@juveco/shared/phones";
import { ChevronLeft, ChevronRight, CirclePlus, MapPin, Pencil, RotateCcw, Star, Trash2, Zap } from "lucide-react";
import { useEffect, useState } from "react";

import FieldError from "@/common/components/field-error";
import InfoTip from "@/common/components/info-tip";
import Select, { type IOption } from "@/common/components/select";
import Stepper from "@/common/components/stepper";
import TextField from "@/common/components/text-field";
import { useSessionRole } from "@/common/hooks/use-session-role";
import { toDetailsPayload, toPersonPayload } from "@/common/utils/person-form";
import CensusContactStep from "@/modules/census/components/census-contact-step";
import CensusPersonModal from "@/modules/census/components/census-person-modal";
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
  hasProgress,
  loadDraft,
  loadSubmitter,
  saveDraft,
  saveSubmitter,
} from "@/modules/census/utils/census-draft";
import DwellingLocationStep from "@/modules/dwellings/components/dwelling-location-step";
import type { TMemberPersonValues } from "@/modules/dwellings/utils/member-form";
import { SITE } from "@/modules/public/data/site";

/* El paso 0 (elegir el barrio) es la portada: el stepper aparece recién desde «Vivienda». */
const STEPS = [{ title: "Vivienda" }, { title: "Ubicación" }, { title: "Personas" }, { title: "Enviar" }] as const;
const BARRIO_STEP = 0;
const DWELLING_STEP = 1;
const LOCATION_STEP = 2;
const PEOPLE_STEP = 3;
const LAST_STEP = STEPS.length;

const WALL_MATERIAL_HELP = "Elige el material de las paredes. Si hay varios, el que más predomina.";
const MATERIAL_OPTIONS: IOption[] = Object.entries(wallMaterialLabels).map(([value, label]) => ({ value, label }));
const NEIGHBORHOOD_OPTIONS = NEIGHBORHOODS.map((neighborhood) => ({ value: neighborhood.id, label: neighborhood.name }));

/* Color de cada estado al elegirlo: de nada a grave. */
const STATUS_SELECTED_CLASS: Record<EDwellingStatus, string> = {
  [EDwellingStatus.NONE]: "border-success bg-success/10 text-success",
  [EDwellingStatus.AFFECTED]: "border-yellow bg-yellow/15 text-foreground",
  [EDwellingStatus.SEVERELY_AFFECTED]: "border-orange bg-orange/15 text-foreground",
  [EDwellingStatus.UNINHABITABLE]: "border-destructive bg-destructive/10 text-destructive",
};

type TErrors = Partial<Record<string, string>>;

const errorsOf = (message: string | undefined) => (message ? [{ message }] : []);
const scrollToTop = () => window.scrollTo({ top: 0, behavior: "smooth" });

interface ICensusFormProps {
  /** Después de enviar: la pantalla de gracias. */
  onSent: () => void;
}

/**
 * Formulario público de empadronamiento: cualquiera lo llena sin cuenta (voluntarios o las mismas
 * familias), pensado para el celular y para gente que no maneja bien la tecnología.
 * - Portada: título, para qué sirve y el barrio; tocar un barrio ya pasa al siguiente paso.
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
  const [isPersonModalOpen, setIsPersonModalOpen] = useState(false);
  const [isSendModalOpen, setIsSendModalOpen] = useState(false);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [errors, setErrors] = useState<TErrors>({});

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

  const head = people.find((person) => person.values.isHead)?.values ?? people[0]?.values;
  const isContactAsked = head !== undefined && head.phone.number.trim() === "";
  const neighborhoodName = NEIGHBORHOODS.find((item) => item.id === dwelling.neighborhoodId)?.name ?? "";
  const submitterNumber = submitter.phone.number.trim();
  const submitterLabel = isSignedIn
    ? null
    : `${submitter.name.trim()} · ${formatInternationalPhone(submitter.phone.countryPrefix, submitterNumber)}`;

  /* Lo que falta en cada paso, con un mensaje claro bajo el campo. */
  const stepErrors = (index: number): TErrors => {
    if (index === DWELLING_STEP) {
      return {
        wallMaterial: dwelling.wallMaterial ? undefined : "Elige de qué material son las paredes.",
        wallMaterialOther:
          dwelling.wallMaterial === EWallMaterial.OTHER && !dwelling.wallMaterialOther.trim()
            ? "Escribe de qué material son las paredes."
            : undefined,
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

  const startOver = () => {
    clearDraft();
    setDraft(EMPTY_DRAFT);
    setIsRestored(false);
    setErrors({});
  };

  const openPersonModal = (person: IPersonDraft | null) => {
    setEditing(person);
    setIsPersonModalOpen(true);
  };

  /* Solo un jefe(a): si se marca a otra persona, la anterior deja de serlo. */
  const savePerson = (values: TMemberPersonValues) => {
    setDraft((current) => {
      const cleared = values.isHead
        ? current.people.map((person) => ({ ...person, values: { ...person.values, isHead: false } }))
        : current.people;
      const nextPeople = editing
        ? cleared.map((person) => (person.key === editing.key ? { ...person, values } : person))
        : [...cleared, { key: crypto.randomUUID(), values }];
      return { ...current, people: nextPeople };
    });
    clearError("people");
  };

  const removePerson = (key: string) =>
    setDraft((current) => {
      const remaining = current.people.filter((person) => person.key !== key);
      /* Si se quitó al jefe(a), el primero que queda pasa a serlo. */
      const hasHead = remaining.some((person) => person.values.isHead);
      const nextPeople = remaining.map((person, index) =>
        !hasHead && index === 0 ? { ...person, values: { ...person.values, isHead: true } } : person,
      );
      return { ...current, people: nextPeople };
    });

  const toMember = (values: TMemberPersonValues): ICensusMemberInput => ({
    person: {
      ...toPersonPayload(values),
      /* La persona vive en el barrio de la vivienda. */
      neighborhoodId: dwelling.neighborhoodId,
      details: toDetailsPayload(values),
    },
    isHead: values.isHead,
    relationship: values.isHead ? undefined : (values.relationship as EFamilyRelationship),
  });

  const submit = async () => {
    const contactNumber = contactPhone.number.trim();
    const payload: ICensusSubmissionInput = {
      dwelling: {
        neighborhoodId: dwelling.neighborhoodId,
        meterNumber: dwelling.meterNumber.trim() || null,
        latitude: dwelling.position?.latitude ?? null,
        longitude: dwelling.position?.longitude ?? null,
        status: dwelling.status,
        wallMaterial: dwelling.wallMaterial || null,
        wallMaterialOther: dwelling.wallMaterial === EWallMaterial.OTHER ? dwelling.wallMaterialOther.trim() : null,
        note: dwelling.note.trim() || null,
      },
      members: people.map((person) => toMember(person.values)),
      contact:
        isContactAsked && contactNumber
          ? { name: contactName.trim(), phone: { countryPrefix: contactPhone.countryPrefix, number: contactNumber } }
          : null,
      submitter: isSignedIn
        ? null
        : { name: submitter.name.trim(), phone: { countryPrefix: submitter.phone.countryPrefix, number: submitterNumber } },
      captchaToken: captchaToken ?? undefined,
    };
    const result = await SubmitCensus.handler(payload);
    if (result) {
      setIsSendModalOpen(false);
      clearDraft();
      onSent();
    }
  };

  /* Portada: título, para qué sirve y el barrio. Nada más, para que entre en la pantalla del celular. */
  if (step === BARRIO_STEP) {
    return (
      <div className="space-y-5">
        <div>
          <h1 className="font-heading text-2xl font-bold text-foreground">Empadronamiento de viviendas</h1>
          <p className="mt-1 text-base text-muted-foreground">
            {SITE.fullName}. Registra tu casa y a las personas que viven en ella para que reciban las ayudas que lleguen
            al pueblo. Toma unos 5 minutos.
          </p>
        </div>
        <div className="space-y-2">
          <Label id="census-neighborhood" className="text-base">
            ¿En qué barrio está la casa?
          </Label>
          <ChoiceTiles
            labelledBy="census-neighborhood"
            options={NEIGHBORHOOD_OPTIONS}
            value={dwelling.neighborhoodId}
            onChange={chooseNeighborhood}
          />
        </div>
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
            <StepHelp>¿Después de las lluvias recientes, en qué estado quedó tu vivienda? Elige también el material de las paredes. El medidor, si no lo sabes, déjalo vacío.</StepHelp>

            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <MapPin aria-hidden className="size-4 text-primary" />
              Barrio <span className="font-semibold text-foreground">{neighborhoodName}</span>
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
                  label="Número de medidor de luz (opcional)"
                  icon={Zap}
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength={DWELLING_METER_MAX_LENGTH}
                  placeholder="Ingresa el número del medidor"
                  value={dwelling.meterNumber}
                  errors={[]}
                  onValueChange={(meterNumber) => patchDwelling({ meterNumber })}
                />
                <p className="text-xs text-muted-foreground">Está impreso en el medidor. Si la casa no tiene, déjalo vacío.</p>
              </div>

              <div className="space-y-2">
                <div className="flex items-center gap-1.5">
                  <Label htmlFor="census-material">Material de las paredes</Label>
                  <InfoTip label="Ayuda sobre el material de las paredes">{WALL_MATERIAL_HELP}</InfoTip>
                </div>
                <Select
                  inputId="census-material"
                  options={MATERIAL_OPTIONS}
                  placeholder="Elige el material"
                  isSearchable={false}
                  isInvalid={Boolean(errors.wallMaterial)}
                  value={MATERIAL_OPTIONS.find((option) => option.value === dwelling.wallMaterial) ?? null}
                  onChange={(option) => {
                    patchDwelling({ wallMaterial: (option?.value ?? "") as EWallMaterial | "" });
                    clearError("wallMaterial");
                  }}
                />
                <FieldError errors={errorsOf(errors.wallMaterial)} />
              </div>

              {dwelling.wallMaterial === EWallMaterial.OTHER && (
                <div className="sm:col-span-2">
                  <TextField
                    id="census-material-other"
                    label="¿De qué material son?"
                    autoComplete="off"
                    maxLength={DWELLING_WALL_MATERIAL_OTHER_MAX_LENGTH}
                    placeholder="Ingresa el material"
                    value={dwelling.wallMaterialOther}
                    errors={errorsOf(errors.wallMaterialOther)}
                    onValueChange={(wallMaterialOther) => patchDwelling({ wallMaterialOther })}
                  />
                </div>
              )}
            </div>
          </div>
        )}

        {step === LOCATION_STEP && (
          <div>
            <StepHelp>
              El mapa busca dónde estás. Si no es la casa, arrastra el pin o toca el mapa donde queda. Si no sabes, sigue
              sin marcarla.
            </StepHelp>
            <DwellingLocationStep
              position={dwelling.position}
              onChange={(position) => patchDwelling({ position })}
              shouldLocateOnMount
            />
          </div>
        )}

        {step === PEOPLE_STEP && (
          <div>
            <StepHelp>
              Agrega a todas las personas que viven en la casa, empezando por el jefe o jefa de hogar. Bebés y niños
              también cuentan.
            </StepHelp>

            {/* Lista con su fila «⊕ Agregar persona» al pie, como la tabla de integrantes. */}
            <ul className="divide-y divide-border overflow-hidden rounded-sm border border-border">
              {people.map((person) => (
                <li key={person.key} className="flex items-center gap-3 px-4 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="flex min-w-0 items-center gap-1.5">
                      <span className="truncate font-semibold text-foreground">{personNameOf(person)}</span>
                      {person.values.isHead && (
                        <Star aria-label="Jefe(a) de hogar" className="size-4 shrink-0 fill-primary text-primary" />
                      )}
                    </p>
                    <p className="truncate text-sm text-muted-foreground">
                      {personRoleOf(person)} ·{" "}
                      {person.values.documentNumber ? `DNI ${person.values.documentNumber}` : "Sin DNI"}
                    </p>
                  </div>
                  <IconButton label="Corregir" isBordered onClick={() => openPersonModal(person)}>
                    <Pencil />
                  </IconButton>
                  <IconButton label="Quitar" tone="destructive" isBordered onClick={() => removePerson(person.key)}>
                    <Trash2 />
                  </IconButton>
                </li>
              ))}
              <li>
                <button
                  type="button"
                  onClick={() => openPersonModal(null)}
                  className="flex min-h-12 w-full cursor-pointer items-center gap-2 px-4 text-sm font-medium text-muted-foreground transition-colors outline-none hover:bg-muted/50 hover:text-foreground focus-visible:bg-muted"
                >
                  <CirclePlus aria-hidden className="size-5 text-primary" />
                  {people.length === 0 ? "Agregar al jefe o jefa de hogar" : "Agregar otra persona"}
                </button>
              </li>
            </ul>
            <FieldError errors={errorsOf(errors.people)} />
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
        isFirstPerson={people.length === 0}
        onSave={savePerson}
        onClose={() => setIsPersonModalOpen(false)}
      />

      <CensusSendModal
        open={isSendModalOpen}
        draft={draft}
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
