import { apiRequest } from "@/lib/api";

/** Los apellidos ya escritos, sin quién los lleva: público, también para el formulario del censo. */
export const listSurnamesRequest = (signal?: AbortSignal) => apiRequest<string[]>("/public/surnames", { signal });
