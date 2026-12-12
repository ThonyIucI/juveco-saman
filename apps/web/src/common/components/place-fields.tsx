import { Label } from "@juveco/ui/components/label";
import { cn } from "@juveco/ui/lib/utils";
import {
  hasNeighborhoods,
  populatedCenterOf,
  selectableNeighborhoodsOf,
  wholeCenterZoneOf,
} from "@juveco/shared/neighborhoods";
import { useEffect, useRef, useState } from "react";

import FieldError from "@/common/components/field-error";
import NeighborhoodBadge from "@/common/components/neighborhood-badge";
import Select, { type IOption } from "@/common/components/select";
import { allowedPopulatedCenters } from "@/common/hooks/use-active-populated-center";

const FULL_ROW_CLASS = "sm:col-span-2";

/* Solo los pueblos de quien entró (Thony, 2026-12-10). */
const populatedCenterOptionsOf = (): IOption[] =>
  allowedPopulatedCenters().map((center) => ({ value: center.id, label: center.name }));

const neighborhoodOptionsOf = (populatedCenterId: string): IOption[] =>
  selectableNeighborhoodsOf(populatedCenterId).map((neighborhood) => ({ value: neighborhood.id, label: neighborhood.name }));

interface IPlaceFieldsProps {
  /** El `id` del select del pueblo; el del barrio lleva `-barrio`. */
  id: string;
  /** El barrio o la zona del pueblo (`neighborhoodId`); `""` sin elegir. */
  value: string;
  /** Sin valor, el pueblo que arranca elegido (el del menú); en Samán falta elegir el barrio. */
  defaultPopulatedCenterId?: string;
  onChange: (neighborhoodId: string) => void;
  onBlur?: () => void;
  errors: readonly ({ message?: string } | undefined)[];
  isOptional?: boolean;
  isDisabled?: boolean;
  /**
   * Si el pueblo abre la fila de la grilla de dos columnas (Thony, 2026-11-30: ningún hueco en
   * blanco). Abriéndola, sin barrio el pueblo ocupa las dos columnas. Si va al lado de otro campo,
   * es el barrio el que queda solo en su fila y ocupa las dos.
   */
  isRowStart?: boolean;
}

/**
 * Centro poblado y, si el pueblo tiene barrios (hoy Samán), el barrio. Guarda un solo valor: el
 * barrio, o la zona única del pueblo cuando no tiene barrios. Son celdas sueltas para que caigan
 * en la grilla de dos columnas del formulario.
 */
export default function PlaceFields({
  id,
  value,
  defaultPopulatedCenterId = "",
  onChange,
  onBlur,
  errors,
  isOptional = false,
  isDisabled = false,
  isRowStart = true,
}: IPlaceFieldsProps) {
  const [populatedCenterId, setPopulatedCenterId] = useState<string>(
    () => populatedCenterOf(value)?.id ?? defaultPopulatedCenterId,
  );
  /* Elegir Samán deja el barrio en blanco a propósito: ese `""` no debe borrar el pueblo elegido. */
  const isBarrioPendingRef = useRef(false);

  /* Si el valor cambia desde afuera (abrir otro registro, «crear y seguir»), el pueblo lo sigue. */
  useEffect(() => {
    if (value) {
      setPopulatedCenterId(populatedCenterOf(value)?.id ?? "");
    } else if (!isBarrioPendingRef.current) {
      setPopulatedCenterId(defaultPopulatedCenterId);
    }
    isBarrioPendingRef.current = false;
    // Solo cuando cambia el valor; el pueblo por defecto se lee en ese momento.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const choosePopulatedCenter = (centerId: string) => {
    setPopulatedCenterId(centerId);
    const zone = centerId && !hasNeighborhoods(centerId) ? wholeCenterZoneOf(centerId) : null;
    isBarrioPendingRef.current = zone === null && centerId !== "";
    onChange(zone?.id ?? "");
  };

  const isBarrioAsked = populatedCenterId !== "" && hasNeighborhoods(populatedCenterId);
  const neighborhoodOptions = isBarrioAsked ? neighborhoodOptionsOf(populatedCenterId) : [];
  const populatedCenterOptions = populatedCenterOptionsOf();
  const isInvalid = errors.length > 0;

  return (
    <>
      <div className={cn("space-y-2", isRowStart && !isBarrioAsked && FULL_ROW_CLASS)}>
        <Label htmlFor={id} isOptional={isOptional}>
          Centro poblado
        </Label>
        <Select
          inputId={id}
          options={populatedCenterOptions}
          placeholder="Elige el centro poblado"
          isClearable={isOptional}
          isDisabled={isDisabled}
          isSearchable={false}
          isInvalid={isInvalid && !isBarrioAsked}
          value={populatedCenterOptions.find((option) => option.value === populatedCenterId) ?? null}
          onBlur={onBlur}
          onChange={(option) => choosePopulatedCenter(option?.value ?? "")}
        />
        {!isBarrioAsked && <FieldError errors={errors} />}
      </div>
      {isBarrioAsked && (
        <div className={cn("space-y-2", !isRowStart && FULL_ROW_CLASS)}>
          <Label htmlFor={`${id}-barrio`} isOptional={isOptional}>
            Barrio
          </Label>
          <Select
            inputId={`${id}-barrio`}
            options={neighborhoodOptions}
            placeholder="Elige el barrio"
            isDisabled={isDisabled}
            isSearchable={false}
            isInvalid={isInvalid}
            /* Cada barrio en su color, en el menú y en lo elegido. */
            formatOptionLabel={(option) => (
              <NeighborhoodBadge neighborhood={{ id: option.value, name: option.label }} hasIcon={false} />
            )}
            value={neighborhoodOptions.find((option) => option.value === value) ?? null}
            onBlur={onBlur}
            onChange={(option) => onChange(option?.value ?? "")}
          />
          <FieldError errors={errors} />
        </div>
      )}
    </>
  );
}
