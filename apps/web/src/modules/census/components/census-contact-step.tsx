import { Label } from "@juveco/ui/components/label";
import { Textarea } from "@juveco/ui/components/textarea";
import { DWELLING_TEXT_MAX_LENGTH } from "@juveco/shared/dwellings";
import { FAMILY_CONTACT_NAME_MAX_LENGTH } from "@juveco/shared/families";
import { type IPhone, phoneError } from "@juveco/shared/phones";
import { Phone } from "lucide-react";
import { useEffect, useRef } from "react";

import FieldError from "@/common/components/field-error";
import PhoneInput from "@/common/components/phone-input";
import TextField from "@/common/components/text-field";
import { StepHelp } from "@/modules/census/components/choice-tiles";
import TurnstileWidget from "@/modules/census/components/turnstile-widget";
import { findCensusSubmitterRequest } from "@/modules/census/services/census.service";
import type { ISubmitterDraft } from "@/modules/census/utils/census-draft";

const SUBMITTER_LOOKUP_DEBOUNCE_MS = 400;

type TErrors = Partial<Record<string, string>>;

const errorsOf = (message: string | undefined) => (message ? [{ message }] : []);

/*
  Escrito el celular, busca si ya envió antes y pone su nombre. Solo si el nombre está vacío o
  todavía es el que puso esta búsqueda: lo escrito a mano no se pisa.
*/
const useSubmitterNameAutofill = (submitter: ISubmitterDraft, onChange: (next: ISubmitterDraft) => void, isEnabled: boolean) => {
  const filledRef = useRef("");
  const submitterRef = useRef(submitter);
  submitterRef.current = submitter;
  const { countryPrefix, number } = submitter.phone;
  const isValid = number.trim() !== "" && phoneError(countryPrefix, number.trim()) === null;

  useEffect(() => {
    if (!isEnabled || !isValid) {
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const found = await findCensusSubmitterRequest({ countryPrefix, number: number.trim() }, controller.signal);
        const current = submitterRef.current;
        const isOurs = current.name.trim() === "" || current.name === filledRef.current;
        if (found && isOurs && !controller.signal.aborted) {
          filledRef.current = found.name;
          onChange({ ...current, name: found.name });
        }
      } catch {
        /* Sin búsqueda, se escribe a mano. */
      }
    }, SUBMITTER_LOOKUP_DEBOUNCE_MS);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [countryPrefix, number, isValid, isEnabled]);
};

interface ICensusContactStepProps {
  /** Con sesión no se pide contacto: ya se sabe quién envía. */
  isSignedIn: boolean;
  submitter: ISubmitterDraft;
  onSubmitterChange: (next: ISubmitterDraft) => void;
  /** El jefe(a) no tiene celular: se pide el de un vecino o familiar. */
  isContactAsked: boolean;
  contactName: string;
  contactPhone: IPhone;
  onContactNameChange: (value: string) => void;
  onContactPhoneChange: (value: IPhone) => void;
  note: string;
  onNoteChange: (value: string) => void;
  siteKey: string | undefined;
  onCaptchaToken: (token: string | null) => void;
  errors: TErrors;
}

/** Último paso: quién llena (celular primero), el contacto del jefe sin celular y una nota. */
export default function CensusContactStep({
  isSignedIn,
  submitter,
  onSubmitterChange,
  isContactAsked,
  contactName,
  contactPhone,
  onContactNameChange,
  onContactPhoneChange,
  note,
  onNoteChange,
  siteKey,
  onCaptchaToken,
  errors,
}: ICensusContactStepProps) {
  useSubmitterNameAutofill(submitter, onSubmitterChange, !isSignedIn);

  return (
    <div className="space-y-5">
      <StepHelp>
        {isSignedIn
          ? "Último paso. Si hay algo que la junta deba saber, escríbelo en la nota. Luego toca «Enviar»."
          : "Último paso. Déjanos tu celular y tu nombre por si falta algún dato. La junta revisará todo antes de agregarlo al padrón."}
      </StepHelp>

      {!isSignedIn && (
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="census-submitter-phone">Tu celular</Label>
            <PhoneInput
              id="census-submitter-phone"
              icon={Phone}
              value={submitter.phone}
              isInvalid={Boolean(errors.submitterPhone)}
              onChange={(phone) => onSubmitterChange({ ...submitter, phone })}
            />
            <FieldError errors={errorsOf(errors.submitterPhone)} />
          </div>
          <TextField
            id="census-submitter-name"
            label="Tu nombre"
            autoComplete="name"
            maxLength={FAMILY_CONTACT_NAME_MAX_LENGTH}
            placeholder="Ingresa tu nombre"
            value={submitter.name}
            errors={errorsOf(errors.submitterName)}
            onValueChange={(name) => onSubmitterChange({ ...submitter, name })}
          />
        </div>
      )}

      {/* El jefe(a) no tiene celular: un número de un vecino o familiar para avisarle de las ayudas. */}
      {isContactAsked && (
        <div className="space-y-3 border-t border-border pt-4">
          <p className="text-sm text-muted-foreground">
            El jefe(a) de hogar no tiene celular. ¿Hay un vecino o familiar al que podamos llamar para avisarle? Puedes
            dejarlo vacío.
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="census-contact-phone">Su celular</Label>
              <PhoneInput
                id="census-contact-phone"
                icon={Phone}
                value={contactPhone}
                isInvalid={Boolean(errors.contactPhone)}
                onChange={onContactPhoneChange}
              />
              <FieldError errors={errorsOf(errors.contactPhone)} />
            </div>
            <TextField
              id="census-contact-name"
              label="¿De quién es el número?"
              autoComplete="off"
              maxLength={FAMILY_CONTACT_NAME_MAX_LENGTH}
              placeholder="Ej. Rosa, vecina"
              value={contactName}
              errors={errorsOf(errors.contactName)}
              onValueChange={onContactNameChange}
            />
          </div>
        </div>
      )}

      <div className="space-y-2">
        <Label htmlFor="census-note" isOptional>Nota</Label>
        <Textarea
          id="census-note"
          rows={3}
          maxLength={DWELLING_TEXT_MAX_LENGTH}
          placeholder="Ingresa algo que debamos saber: daños, referencias para llegar…"
          value={note}
          onChange={(event) => onNoteChange(event.target.value)}
          className="min-h-24 rounded-lg border border-field-border bg-field px-4 py-3 text-sm font-medium focus-visible:ring-4 focus-visible:ring-ring/30 dark:bg-field"
        />
      </div>

      {siteKey && !isSignedIn && (
        <div className="space-y-1">
          <TurnstileWidget siteKey={siteKey} onToken={onCaptchaToken} />
          <FieldError errors={errorsOf(errors.captcha)} />
        </div>
      )}
    </div>
  );
}
