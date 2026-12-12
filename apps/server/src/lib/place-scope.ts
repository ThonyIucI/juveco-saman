import { neighborhoodOf } from "@juveco/shared/neighborhoods";
import { POPULATED_CENTER_SCOPE_MESSAGE, populatedCenterScopeOf } from "@juveco/shared/roles";
import type { Context } from "hono";
import { createMiddleware } from "hono/factory";

import type { TAppEnv } from "./app-env";
import { forbidden } from "./errors";

/** Los centros poblados de quien entró; `null` es todos. */
export type TPlaceScope = readonly string[] | null;

export const placeScopeOf = (context: Context<TAppEnv>): TPlaceScope => populatedCenterScopeOf(context.get("user"));

/** Si el barrio cae en sus pueblos. Sin barrio, solo quien ve todos. */
export const isNeighborhoodInScope = (scope: TPlaceScope, neighborhoodId: string | null | undefined): boolean => {
  if (scope === null) {
    return true;
  }
  const centerId = neighborhoodOf(neighborhoodId ?? null)?.populatedCenterId;
  return centerId !== undefined && scope.includes(centerId);
};

export const assertNeighborhoodInScope = (scope: TPlaceScope, neighborhoodId: string | null | undefined): void => {
  if (!isNeighborhoodInScope(scope, neighborhoodId)) {
    throw forbidden(POPULATED_CENTER_SCOPE_MESSAGE);
  }
};

/** Deja solo lo de sus pueblos. */
export const filterInScope = <T>(
  scope: TPlaceScope,
  items: readonly T[],
  neighborhoodIdOf: (item: T) => string | null | undefined,
): T[] => (scope === null ? [...items] : items.filter((item) => isNeighborhoodInScope(scope, neighborhoodIdOf(item))));

/**
 * Va después de `requireAuth` en las rutas con `:id`: busca el barrio del registro y corta si es
 * de otro pueblo. Si no existe, sigue: la ruta responde su propio «no encontramos».
 */
export const requireInScope = (findNeighborhoodId: (id: string) => Promise<string | null | undefined>) =>
  createMiddleware<TAppEnv>(async (context, next) => {
    const scope = placeScopeOf(context);
    const id = context.req.param("id");
    if (scope !== null && id) {
      const neighborhoodId = await findNeighborhoodId(id);
      if (neighborhoodId !== undefined) {
        assertNeighborhoodInScope(scope, neighborhoodId);
      }
    }
    await next();
  });
