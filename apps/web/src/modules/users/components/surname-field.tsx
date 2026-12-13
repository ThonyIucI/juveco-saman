import { PERSON_NAME_MAX_LENGTH } from "@juveco/shared/people";
import { cn } from "@juveco/ui/lib/utils";
import { type KeyboardEvent, useId, useState } from "react";

import TextField from "@/common/components/text-field";
import { rememberSurnames, useSurnames } from "@/modules/users/hooks/use-surnames";

/* Más no ayudan: si no está entre los primeros, se escribe una letra más. */
const MAX_SUGGESTIONS = 6;
/* Cerrar la lista después del clic en una sugerencia, no antes. */
const BLUR_CLOSE_DELAY_MS = 150;

/* Sin tildes ni mayúsculas: «perez» encuentra «PÉREZ». */
const fold = (text: string) => text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();

interface ISurnameFieldProps {
  id: string;
  label: string;
  placeholder: string;
  value: string;
  errors: readonly ({ message?: string } | undefined)[];
  onBlur: () => void;
  onValueChange: (value: string) => void;
}

/**
 * Apellido con sugerencias de los que ya existen (backlog de apellidos, 2026-12-12): al teclear
 * «Per» aparecen PÉREZ, PEREIRA…; elegir uno lo deja escrito exactamente igual. Solo sugiere por
 * cómo empieza, nunca corrige solo: URBINA y URVINA son familias distintas. Si no está, se sigue
 * escribiendo y queda el nuevo.
 */
export default function SurnameField({ id, label, placeholder, value, errors, onBlur, onValueChange }: ISurnameFieldProps) {
  const listId = useId();
  const surnames = useSurnames();
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  const term = fold(value);
  const suggestions = term
    ? surnames
        .filter((surname) => fold(surname).startsWith(term) && surname !== value.trim())
        .slice(0, MAX_SUGGESTIONS)
    : [];
  const isListShown = isOpen && suggestions.length > 0;

  const choose = (surname: string) => {
    onValueChange(surname);
    setIsOpen(false);
    setActiveIndex(-1);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (!isListShown) {
      return;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActiveIndex((current) => (current + step + suggestions.length) % suggestions.length);
      return;
    }
    if (event.key === "Escape") {
      setIsOpen(false);
      return;
    }
    /* Enter elige solo si se marcó una con las flechas: si no, el formulario sigue como siempre. */
    const active = suggestions[activeIndex];
    if (event.key === "Enter" && active) {
      event.preventDefault();
      choose(active);
    }
  };

  return (
    <div className="relative">
      <TextField
        id={id}
        label={label}
        isOptional
        autoCapitalize="characters"
        autoComplete="off"
        maxLength={PERSON_NAME_MAX_LENGTH}
        placeholder={placeholder}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={isListShown}
        aria-controls={listId}
        aria-activedescendant={isListShown && activeIndex >= 0 ? `${listId}-${activeIndex}` : undefined}
        value={value}
        errors={errors}
        onFocus={() => setIsOpen(true)}
        onKeyDown={handleKeyDown}
        onBlur={() => {
          /* El que se escribió también se sugiere en el siguiente integrante de la familia. */
          rememberSurnames(value);
          onBlur();
          window.setTimeout(() => setIsOpen(false), BLUR_CLOSE_DELAY_MS);
        }}
        onValueChange={(next) => {
          onValueChange(next);
          setIsOpen(true);
          setActiveIndex(-1);
        }}
      />

      {isListShown && (
        <ul
          id={listId}
          role="listbox"
          aria-label={`Apellidos que ya existen para ${label.toLowerCase()}`}
          className="absolute inset-x-0 top-full z-20 mt-1 max-h-64 overflow-y-auto rounded-2xl bg-popover p-1.5 shadow-elevated"
        >
          {suggestions.map((surname, index) => (
            <li key={surname} id={`${listId}-${index}`} role="option" aria-selected={index === activeIndex}>
              <button
                type="button"
                tabIndex={-1}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(surname)}
                className={cn(
                  "flex w-full cursor-pointer items-center rounded-lg px-3 py-2 text-left font-medium text-foreground transition-colors hover:bg-muted",
                  index === activeIndex && "bg-muted",
                )}
              >
                {surname}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
