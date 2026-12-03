import { fullName } from "@juveco/shared/people";
import type { IPersonMatchResource } from "@juveco/shared/user-profiles";
import { cn } from "@juveco/ui/lib/utils";
import { useEffect, useState } from "react";

import ConfirmModal from "@/common/components/confirm-modal";

/** El dato que choca con alguien ya registrado: al decir «no es la misma», se corrige ese. */
export type TDuplicateField = "documentNumber" | "phone";

/**
 * Lo que se encontró al crear a una persona:
 * - `same`: el DNI y/o el celular ya son de alguien: o es esa persona, o hay que corregir el dato;
 * - `split`: el DNI es de una persona y el celular de otra: no se puede unir a las dos;
 * - `name`: solo se parece el nombre: puede ser alguna de ellas o alguien nuevo.
 */
export type TDuplicateCheck =
  | { kind: "same"; match: IPersonMatchResource; fields: TDuplicateField[] }
  | { kind: "split"; documentMatch: IPersonMatchResource; phoneMatch: IPersonMatchResource }
  | { kind: "name"; matches: IPersonMatchResource[] };

interface IDuplicateSources {
  documentMatch: IPersonMatchResource | null;
  phoneMatch: IPersonMatchResource | null;
  nameMatches: IPersonMatchResource[];
}

/** Qué preguntar antes de crear; `null` si no hay nadie parecido. El DNI y el celular pesan más que el nombre. */
export const duplicateCheckOf = ({ documentMatch, phoneMatch, nameMatches }: IDuplicateSources): TDuplicateCheck | null => {
  if (documentMatch && phoneMatch && documentMatch.id !== phoneMatch.id) {
    return { kind: "split", documentMatch, phoneMatch };
  }
  const match = documentMatch ?? phoneMatch;
  if (match) {
    const fields: TDuplicateField[] = [
      ...(documentMatch ? (["documentNumber"] as const) : []),
      ...(phoneMatch ? (["phone"] as const) : []),
    ];
    return { kind: "same", match, fields };
  }
  return nameMatches.length > 0 ? { kind: "name", matches: nameMatches } : null;
};

const FIELD_LABELS: Record<TDuplicateField, string> = { documentNumber: "DNI", phone: "celular" };

const KEEP_NOTE = "Se actualizan sus datos con lo que escribiste; lo que dejaste vacío se conserva.";

/* «ROSA QUISPE (DNI 12345678)»: el DNI ayuda a distinguir a dos con el mismo nombre. */
const matchText = (match: IPersonMatchResource) =>
  match.documentNumber ? `${fullName(match)} (DNI ${match.documentNumber})` : fullName(match);

interface IDuplicatePersonConfirmProps {
  check: TDuplicateCheck | null;
  loading: boolean;
  /** «Es la misma»: se actualiza esa persona en vez de crear otra. */
  onUseExisting: (id: string) => void;
  /** Solo por nombre: «Es otra persona», se crea igual. */
  onCreateNew: () => void;
  /** «No es la misma»: vuelve al formulario, al dato que hay que cambiar. */
  onFix: (field: TDuplicateField) => void;
}

/**
 * La confirmación antes de crear a alguien que se parece a una persona ya registrada (Thony,
 * 2026-12-02): en vez de bloquear, pregunta si es la misma; si lo es, se actualiza su registro.
 */
export default function DuplicatePersonConfirm({
  check,
  loading,
  onUseExisting,
  onCreateNew,
  onFix,
}: IDuplicatePersonConfirmProps) {
  /* Solo por nombre: a quién se elige; "" = es otra persona. */
  const [nameChoice, setNameChoice] = useState("");

  useEffect(() => {
    setNameChoice("");
  }, [check]);

  if (check?.kind === "split") {
    return (
      <ConfirmModal
        open
        title="Son dos personas distintas"
        description={`El DNI ya es de ${matchText(check.documentMatch)} y el celular de ${fullName(check.phoneMatch)}. Corrige el dato que no corresponde.`}
        confirmLabel="Entendido"
        hideCancel
        onConfirm={() => onFix("documentNumber")}
        onCancel={() => onFix("documentNumber")}
      />
    );
  }

  if (check?.kind === "same") {
    const what = check.fields.map((field) => FIELD_LABELS[field]).join(" y el ");
    const verb = check.fields.length > 1 ? "ya son" : "ya es";
    return (
      <ConfirmModal
        open
        title="¿Es la misma persona?"
        description={`El ${what} ${verb} de ${matchText(check.match)}. ${KEEP_NOTE}`}
        confirmLabel="Sí, actualizar sus datos"
        cancelLabel={`No, corregir el ${FIELD_LABELS[check.fields[0]!]}`}
        loading={loading}
        onConfirm={() => onUseExisting(check.match.id)}
        onCancel={() => onFix(check.fields[0]!)}
      />
    );
  }

  const matches = check?.kind === "name" ? check.matches : [];
  return (
    <ConfirmModal
      open={check?.kind === "name"}
      title="¿Ya está registrada?"
      description={`Hay ${matches.length === 1 ? "alguien" : "personas"} con un nombre parecido. Si es una de ellas, elígela: ${KEEP_NOTE}`}
      confirmLabel={nameChoice ? "Actualizar sus datos" : "Crear nueva persona"}
      cancelLabel="Volver al formulario"
      loading={loading}
      onConfirm={() => (nameChoice ? onUseExisting(nameChoice) : onCreateNew())}
      onCancel={() => onFix("documentNumber")}
    >
      <div role="radiogroup" aria-label="Quién es" className="space-y-1.5">
        {[...matches.map((match) => ({ id: match.id, label: matchText(match) })), { id: "", label: "Ninguna: es otra persona" }].map(
          (option) => {
            const isSelected = nameChoice === option.id;
            return (
              <button
                key={option.id || "new"}
                type="button"
                role="radio"
                aria-checked={isSelected}
                onClick={() => setNameChoice(option.id)}
                className={cn(
                  "flex w-full cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2.5 text-left text-sm transition-colors",
                  isSelected ? "border-primary bg-primary/5 font-medium text-foreground" : "border-border text-muted-foreground",
                )}
              >
                <span
                  aria-hidden
                  className={cn(
                    "size-4 shrink-0 rounded-full border",
                    isSelected ? "border-[5px] border-primary" : "border-field-border",
                  )}
                />
                {option.label}
              </button>
            );
          },
        )}
      </div>
    </ConfirmModal>
  );
}
