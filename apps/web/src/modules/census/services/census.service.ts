import type {
  ICensusApproveInput,
  ICensusRejectInput,
  ICensusSubmissionDetailResource,
  ICensusSubmissionInput,
  ICensusSubmissionResource,
  ICensusSubmitterLookup,
} from "@juveco/shared/census-submissions";
import type { IPhone } from "@juveco/shared/phones";
import type { IDocumentLookupResource } from "@juveco/shared/user-profiles";

import { apiRequest } from "@/lib/api";

const SUBMISSIONS_PATH = "/census-submissions";
const submissionPath = (id: string) => `${SUBMISSIONS_PATH}/${id}`;

const PUBLIC_PATH = "/public/census-submissions";

/** Formulario público: sin sesión (si la hay, el servidor la usa como autor). */
export const submitCensusRequest = (payload: ICensusSubmissionInput) =>
  apiRequest<{ id: string }>(PUBLIC_PATH, { method: "POST", body: payload });

/** Autocompletar por DNI en el formulario público (con límite por conexión). */
export const publicLookupDocumentRequest = (documentNumber: string, signal?: AbortSignal) =>
  apiRequest<IDocumentLookupResource | null>(
    `${PUBLIC_PATH}/document-lookup?${new URLSearchParams({ documentNumber }).toString()}`,
    { signal },
  );

/** El nombre con el que ese celular ya envió antes. */
export const findCensusSubmitterRequest = (phone: IPhone, signal?: AbortSignal) =>
  apiRequest<ICensusSubmitterLookup | null>(
    `${PUBLIC_PATH}/submitter?${new URLSearchParams({ countryPrefix: phone.countryPrefix, number: phone.number }).toString()}`,
    { signal },
  );

export const listCensusSubmissionsRequest = (signal?: AbortSignal) =>
  apiRequest<ICensusSubmissionResource[]>(SUBMISSIONS_PATH, { signal });

export const getCensusSubmissionRequest = (id: string, signal?: AbortSignal) =>
  apiRequest<ICensusSubmissionDetailResource>(submissionPath(id), { signal });

export const approveCensusSubmissionRequest = (id: string, payload: ICensusApproveInput) =>
  apiRequest<{ dwellingId: string }>(`${submissionPath(id)}/approve`, { method: "POST", body: payload });

export const rejectCensusSubmissionRequest = (id: string, payload: ICensusRejectInput) =>
  apiRequest<ICensusSubmissionDetailResource>(`${submissionPath(id)}/reject`, { method: "POST", body: payload });
