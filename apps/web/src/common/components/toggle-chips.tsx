import { cn } from "@juveco/ui/lib/utils";

export interface IToggleChipOption {
  value: string;
  label: string;
}

interface IToggleChipsProps {
  /** El id del `Label` que nombra al grupo. */
  labelledBy: string;
  options: readonly IToggleChipOption[];
  value: readonly string[];
  onChange: (value: string[]) => void;
}

/** Opciones que se prenden y se apagan; se puede elegir varias (condiciones, medios de vida…). */
export default function ToggleChips({ labelledBy, options, value, onChange }: IToggleChipsProps) {
  const toggle = (option: string) =>
    onChange(value.includes(option) ? value.filter((item) => item !== option) : [...value, option]);

  return (
    <div role="group" aria-labelledby={labelledBy} className="flex flex-wrap gap-2">
      {options.map((option) => {
        const isSelected = value.includes(option.value);
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={isSelected}
            onClick={() => toggle(option.value)}
            className={cn(
              "flex h-control cursor-pointer items-center rounded-lg border px-4 text-sm font-semibold whitespace-nowrap transition-colors outline-none focus-visible:ring-4 focus-visible:ring-ring/30",
              isSelected
                ? "border-primary bg-primary/10 text-primary"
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
