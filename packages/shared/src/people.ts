/**
 * Datos de una persona (acordado 2026-11-07): nombres, apellidos, barrio y cómo escribirle
 * por WhatsApp (número o usuario).
 */
import type { IPhone } from "./phones";

export const PERSON_NAME_MIN_LENGTH = 2;
export const PERSON_NAME_MAX_LENGTH = 60;
export const PERSON_NOTE_MAX_LENGTH = 200;

export const FIRST_NAME_LENGTH_MESSAGE = "Los nombres van de 2 a 60 letras.";
export const PATERNAL_LAST_NAME_LENGTH_MESSAGE = "El apellido paterno va hasta 60 letras.";
export const MATERNAL_LAST_NAME_LENGTH_MESSAGE = "El apellido materno va hasta 60 letras.";
export const PERSON_NOTE_LENGTH_MESSAGE = "La nota va hasta 200 letras.";

/**
 * Nombres y apellidos todo en mayúscula, como en el DNI (Thony, 2026-11-30; antes iban con
 * mayúscula inicial): «Marcos garrido» → «MARCOS GARRIDO», «Peña» → «PEÑA».
 */
export const upperCaseName = (value: string): string => value.toLocaleUpperCase("es");

/**
 * Cada palabra con mayúscula inicial y el resto en minúscula, para hojas impresas donde las
 * mayúsculas del DNI pesan demasiado (Thony, 2026-12-09): «ROSA PEÑA» → «Rosa Peña».
 */
export const titleCaseName = (value: string): string =>
  value
    .toLocaleLowerCase("es")
    .split(" ")
    .map((word) => word.charAt(0).toLocaleUpperCase("es") + word.slice(1))
    .join(" ");

/** Cómo se llama una persona: nombres y los dos apellidos por separado. */
export interface IPersonName {
  firstName: string;
  /** `null` si no se sabe. */
  paternalLastName: string | null;
  /** `null` si no se sabe. */
  maternalLastName: string | null;
}

/** Lo que se escribe en el formulario y viaja al crear o editar. */
export interface IPersonInput extends IPersonName {
  /** Uno de `NEIGHBORHOODS`; `null` si no se sabe. */
  neighborhoodId: string | null;
  /** Su número de WhatsApp. `null` si no lo tiene. */
  phone: IPhone | null;
  /** Su usuario de WhatsApp, sin «@». `null` si no lo tiene. */
  whatsappUsername: string | null;
  note: string | null;
}

/** «Ana» + «Pérez» + «Ruiz» → «Ana Pérez Ruiz». Sin apellidos, solo los nombres. */
export const fullName = (person: IPersonName): string =>
  [person.firstName, person.paternalLastName, person.maternalLastName].filter(Boolean).join(" ");

/**
 * Primer nombre y primer apellido: «Carlos Daniel» + «Escobar» + «Risco» → «Carlos Escobar». Sin
 * apellido paterno, el materno. Para listas donde no entra el nombre completo.
 */
export const shortName = (person: IPersonName): string =>
  [person.firstName.split(" ")[0], person.paternalLastName ?? person.maternalLastName].filter(Boolean).join(" ");

