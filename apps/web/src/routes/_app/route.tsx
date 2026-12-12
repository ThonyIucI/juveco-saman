import { Outlet, createFileRoute, redirect } from "@tanstack/react-router";

import { parseUserRole, populatedCenterScopeOf } from "@juveco/shared/roles";

import { canOpenPath, homePathForRole } from "@/common/constants/routes";
import { setAllowedPopulatedCenters } from "@/common/hooks/use-active-populated-center";
import { getCachedSession } from "@/lib/session-cache";

/**
 * Layout de todas las pantallas con sesión. Sin sesión → /login. La sesión sale de memoria
 * (`getCachedSession`): cambiar de vista no espera al servidor. Una pantalla que su rol no ve
 * (el brigadista en Panel, Proyectos o Actividades) lo lleva a su inicio, aunque escriba la URL.
 */
export const Route = createFileRoute("/_app")({
  component: AppLayout,
  beforeLoad: async ({ location }) => {
    const session = await getCachedSession();

    if (!session) {
      throw redirect({ to: "/login" });
    }

    const role = parseUserRole(session.user.role);
    if (!canOpenPath(role, location.pathname)) {
      throw redirect({ to: homePathForRole(role), replace: true });
    }
    /* El brigadista con pueblos asignados solo elige entre ellos (Thony, 2026-12-10). */
    setAllowedPopulatedCenters(
      populatedCenterScopeOf({ role, populatedCenterIds: session.user.populatedCenterIds ?? [] }),
    );
    /* `user.id` es el del login; la persona (la que vende y cobra) es `userId`. */
    return { user: { ...session.user, role, personId: session.user.userId ?? "" } };
  },
});

function AppLayout() {
  return <Outlet />;
}
