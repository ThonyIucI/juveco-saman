import { env } from "@juveco/env/server";
import { CENSUS_LOOKUP_TOO_MANY_MESSAGE } from "@juveco/shared/census-submissions";

import { AppError } from "./errors";
import { hashIp } from "./captcha";

const TOO_MANY_REQUESTS = 429;

/**
 * Frena las consultas públicas (DNI, celular) por conexión con el rate limiter de Cloudflare
 * (`PUBLIC_LOOKUP_LIMITER` en wrangler.jsonc): alcanza para llenar el formulario rápido, pero no
 * para recorrer DNIs uno tras otro. Sin el binding (tests) no limita.
 */
export const assertPublicLookupAllowed = async (ip: string | null): Promise<void> => {
  const limiter = env.PUBLIC_LOOKUP_LIMITER;
  const key = await hashIp(ip);
  if (!limiter || !key) {
    return;
  }
  const { success } = await limiter.limit({ key });
  if (!success) {
    throw new AppError(TOO_MANY_REQUESTS, CENSUS_LOOKUP_TOO_MANY_MESSAGE);
  }
};
