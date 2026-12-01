import { cn } from "@juveco/ui/lib/utils";
import type { ReactNode } from "react";
import ReactSelect, { type GroupBase, type Props as ReactSelectProps } from "react-select";
import CreatableReactSelect, { type CreatableProps } from "react-select/creatable";

/* Los mismos altos que `Input` y la barra de la página (`--spacing-control*` del tema). */
const CONTROL_HEIGHTS = { md: "var(--spacing-control)", lg: "var(--spacing-control-lg)" } as const;

type TSelectSize = keyof typeof CONTROL_HEIGHTS;
/* Por encima de la modal (z-50) y de la confirmación (z-60). */
const MENU_Z_INDEX = 70;

export interface IOption {
  value: string;
  label: string;
  /** Dato secundario en el menú, al costado del nombre (p. ej. el correo). */
  description?: string;
  /** A la izquierda, en el menú y en lo elegido (p. ej. el logo del servicio). */
  icon?: ReactNode;
}

interface ISelectProps
  extends Omit<ReactSelectProps<IOption, false>, "className" | "classNames" | "unstyled"> {
  inputId?: string;
  isInvalid?: boolean;
  /** Borde de marca cuando tiene algo elegido (p. ej. un filtro puesto). */
  isHighlighted?: boolean;
  /** `lg` en la barra de la página, junto al buscador; `md` (por defecto) en formularios. */
  size?: TSelectSize;
}

/**
 * Select de la app sobre **react-select** (igual que en el saas): búsqueda al escribir,
 * teclado y lector de pantalla resueltos. El `<select>` nativo solo para listas cortas y
 * fijas; para datos que crecen (usuarios, barrios) va este.
 *
 * El menú se monta en `document.body` para que una modal con scroll no lo recorte.
 */
export default function Select({ isInvalid, isHighlighted, size = "md", ...props }: ISelectProps) {
  return <ReactSelect<IOption, false> {...sharedSelectProps(isInvalid, isHighlighted, size)} {...props} />;
}

interface ICreatableSelectProps
  extends Omit<CreatableProps<IOption, false, GroupBase<IOption>>, "className" | "classNames" | "unstyled"> {
  inputId?: string;
  isInvalid?: boolean;
  /** Borde de marca cuando tiene algo elegido (p. ej. un filtro puesto). */
  isHighlighted?: boolean;
}

/**
 * `Select` que además deja **crear** lo que no está: al escribir un nombre nuevo aparece
 * «Crear «…»» (p. ej. un proveedor desde el formulario de la cuenta, sin salir de él).
 */
export function CreatableSelect({ isInvalid, isHighlighted, ...props }: ICreatableSelectProps) {
  return (
    <CreatableReactSelect<IOption, false, GroupBase<IOption>>
      {...sharedSelectProps(isInvalid, isHighlighted)}
      formatCreateLabel={(input) => `Crear «${input.trim()}»`}
      {...props}
    />
  );
}

interface IMultiSelectProps
  extends Omit<ReactSelectProps<IOption, true>, "className" | "classNames" | "unstyled" | "isMulti" | "placeholder"> {
  inputId?: string;
  isHighlighted?: boolean;
  size?: TSelectSize;
  /** Lo que se lee sin nada elegido («Todos»). */
  placeholder: string;
}

/**
 * Elegir **varias** opciones (filtros: varios barrios, varios estados). Para no crecer en alto, no
 * muestra cada elegida como chip: dice la primera y cuántas más («Afectada +1»). El menú queda
 * abierto mientras se eligen.
 */
export function MultiSelect({ isHighlighted, size = "md", placeholder, value, ...props }: IMultiSelectProps) {
  const chosen = Array.isArray(value) ? (value as readonly IOption[]) : [];
  const summary =
    chosen.length === 0 ? (
      placeholder
    ) : (
      <span className="truncate font-medium text-foreground">
        {chosen[0]?.label}
        {chosen.length > 1 && <span className="text-primary"> +{chosen.length - 1}</span>}
      </span>
    );
  return (
    <ReactSelect<IOption, true>
      {...(sharedSelectProps(undefined, isHighlighted, size) as unknown as Partial<ReactSelectProps<IOption, true>>)}
      isMulti
      closeMenuOnSelect={false}
      hideSelectedOptions={false}
      controlShouldRenderValue={false}
      placeholder={summary}
      value={value}
      {...props}
    />
  );
}

/* Lo que comparten `Select` y `CreatableSelect`: el mismo aspecto y los mismos textos. */
const sharedSelectProps = (
  isInvalid: boolean | undefined,
  isHighlighted: boolean | undefined,
  size: TSelectSize = "md",
) =>
  ({
    unstyled: true,
    menuPortalTarget: typeof document === "undefined" ? undefined : document.body,
    menuPlacement: "auto",
    /*
      `fixed`: con el fondo congelado por una modal, el menú `absolute` intentaba scrollear la
      página para mostrarse entero, no podía y quedaba cortado (filtros en celular). Fijo al
      viewport, se abre hacia donde haya lugar sin tocar el scroll.
    */
    menuPosition: "fixed",
    noOptionsMessage: () => "No hay opciones",
    loadingMessage: () => "Cargando…",
    /*
      Aun con `unstyled`, react-select inyecta con emotion su propio `min-height` (38 px) y
      pisa la clase de Tailwind. Las medidas que tienen que ganar van por `styles`.
    */
    styles: {
      control: (base) => ({ ...base, minHeight: CONTROL_HEIGHTS[size] }),
      menuPortal: (base) => ({ ...base, zIndex: MENU_Z_INDEX }),
    },
    formatOptionLabel: (option, { context }) => (
      <span className="flex min-w-0 items-center gap-2.5">
        {option.icon}
        {context === "menu" && option.description ? (
          /* Una sola línea: el dato secundario al costado, no debajo, para no inflar la fila. */
          <span className="truncate">
            <span className="font-semibold">{option.label}</span>
            <span className="text-muted-foreground"> · {option.description}</span>
          </span>
        ) : (
          <span className="truncate">{option.label}</span>
        )}
      </span>
    ),
    classNames: {
      control: ({ isFocused, isDisabled }) =>
        cn(
          /* `group`: el chevron es parte del control y también reacciona al hover. */
          "group rounded-lg border bg-field px-4 text-sm font-medium transition-colors",
          isDisabled ? "cursor-not-allowed opacity-60" : "cursor-pointer",
          isInvalid
            ? "border-destructive ring-4 ring-destructive/20"
            : isFocused
              ? "border-ring ring-4 ring-ring/30"
              : isHighlighted
                ? "border-primary"
                : /* Al pasar el mouse el borde se oscurece: se nota que se puede tocar (Thony, 2026-11-09). */
                  "border-field-border hover:border-primary/50",
        ),
      valueContainer: () => "gap-1",
      placeholder: () => "font-normal text-placeholder",
      singleValue: () => "text-foreground",
      /*
        El `<input>` de adentro traía su cursor de texto y tapaba la manita del control: al
        pasar el mouse por el medio del select no se veía que se puede tocar (Thony, 2026-11-11).
      */
      input: () => "text-foreground [&_input]:cursor-pointer!",
      indicatorsContainer: () => "gap-1",
      /* El chevron sigue al borde: gris de borde en reposo, y cambia con él en hover, foco o con algo elegido (Thony, 2026-11-09). */
      dropdownIndicator: ({ isFocused }) =>
        cn(
          "transition-colors",
          isFocused ? "text-ring" : isHighlighted ? "text-primary" : "text-field-border group-hover:text-primary/50",
        ),
      clearIndicator: () => "text-muted-foreground hover:text-foreground",
      menu: () => "mt-2 overflow-hidden rounded-2xl bg-popover p-1.5 shadow-elevated",
      menuList: () => "max-h-64",
      /* Opciones agrupadas (p. ej. los perfiles por cuenta): el título del grupo, chico y gris. */
      group: () => "pt-1",
      groupHeading: () => "truncate px-3 pt-2 pb-1 text-xs font-semibold text-muted-foreground",
      option: ({ isFocused, isSelected }) =>
        cn(
          "cursor-pointer rounded-lg px-3 py-2.5 text-sm",
          isSelected
            ? "bg-primary/10 font-semibold text-primary"
            : isFocused
              ? "bg-muted text-foreground"
              : "text-foreground",
        ),
      noOptionsMessage: () => "px-3 py-3 text-sm text-muted-foreground",
      loadingMessage: () => "px-3 py-3 text-sm text-muted-foreground",
    },
  }) satisfies Partial<ReactSelectProps<IOption, false>>;
