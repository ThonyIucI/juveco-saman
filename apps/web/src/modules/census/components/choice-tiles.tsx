import { cn } from "@juveco/ui/lib/utils";

interface IChoiceTilesProps<TValue extends string> {
  labelledBy: string;
  options: readonly { value: TValue; label: string }[];
  value: TValue | "";
  onChange: (value: TValue) => void;
  /** Clase del botón elegido según su valor (p. ej. el estado de la casa por gravedad). */
  selectedClass?: (value: TValue) => string;
  columns?: string;
}

/** Botones grandes para elegir una opción con un toque (barrio, estado): más fácil que una lista. */
export default function ChoiceTiles<TValue extends string>({
  labelledBy,
  options,
  value,
  onChange,
  selectedClass,
  columns = "sm:grid-cols-3",
}: IChoiceTilesProps<TValue>) {
  return (
    <div role="radiogroup" aria-labelledby={labelledBy} className={cn("grid grid-cols-2 gap-2", columns)}>
      {options.map((option) => {
        const isSelected = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={isSelected}
            onClick={() => onChange(option.value)}
            className={cn(
              "flex min-h-12 cursor-pointer items-center justify-center rounded-lg border px-3 py-2 text-center text-sm font-semibold transition-colors outline-none focus-visible:ring-4 focus-visible:ring-ring/30",
              isSelected
                ? (selectedClass?.(option.value) ?? "border-primary bg-primary/10 text-primary")
                : "border-field-border bg-field text-foreground hover:bg-muted",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

/** La línea de ayuda de cada paso: qué hacer, en palabras simples. */
export const StepHelp = ({ children }: { children: string }) => (
  <p className="mb-5 rounded-lg bg-muted px-4 py-3 text-sm text-foreground">{children}</p>
);
