# Accesos a la app

Decisiones sobre quién entra a Juveco y cómo se edita (Thony, 2026-11-09).

## Regla

- **Entra quien tiene acceso** (login con correo y contraseña en `auth_users`). Sin acceso
  no entra, sea cual sea su rol.
- El acceso lo da, cambia o quita **solo el superadmin**, desde la modal de crear o editar
  usuario (switch «Acceso a la app» con rol, correo y contraseña).
- El correo no puede repetirse entre logins. Si cambia la contraseña, se cierran las
  sesiones abiertas de esa persona.
- Apagar el switch a quien ya entraba le **quita el acceso**: se borra su login (sesiones y
  cuentas incluidas) y vuelve a rol Usuario.
- El acceso del superadmin (y el propio) no se edita desde la app.
- Al dar acceso se elige el rol: **Administrador** o **Brigadista** (`ASSIGNABLE_ROLES` en
  `@juveco/shared/roles`). Al editar se puede cambiar; vale desde su siguiente pedido.

## Qué ve cada rol

| Módulo | Brigadista | Administrador | Superadmin |
|---|---|---|---|
| Viviendas: padrón, mapa, solicitudes del censo, Excel (crear, editar, eliminar) | ✔ | ✔ | ✔ |
| Usuarios (crear, editar, eliminar) | ✔ | ✔ | ✔ |
| Panel, Proyectos, Actividades (ventas, pagos, finanzas, equipos) | ✘ | ✔ | ✔ |
| Dar, cambiar o quitar accesos; reabrir proyectos | ✘ | ✘ | ✔ |

- **Brigadista** (2026-11-30): la brigada de Defensa Civil de Samán, que ayuda a llenar el
  padrón. Una cuenta por persona, nunca compartida.
- **Server:** `requireAdmin` cierra proyectos y actividades; viviendas, censo y usuarios
  usan `requireAuth` (cualquiera que entre).
- **Web:** el menú sale de `navItemsForRole` y el layout `/_app` devuelve al brigadista a
  Viviendas si abre otra pantalla (`canOpenPath` en `common/constants/routes.ts`). Un rol
  nuevo se agrega ahí y en `isAdminRole`, no página por página.

## Pendiente: usuarios sin rol que entren

Hoy el server exige además un rol que pueda entrar: `canSignIn` en `@juveco/shared/roles`
deja fuera a `USER` aunque tenga login, y el switch solo ofrece Administrador y Brigadista.
Por ahora no hay usuarios sin rol que deban entrar, así que se deja así.

Si algún día un `USER` debe entrar:

1. Quitar la condición de rol de `canSignIn` (`apps/server/src/middleware/require-role.ts`
   la usa): entrar dependería solo de tener login.
2. Definir qué puede hacer adentro: `requireAuth` deja viviendas y usuarios a cualquiera
   que entre, y el menú (`navItemsForRole`) le mostraría todo si no se le da su lista.
3. Agregar `USER` a `ASSIGNABLE_ROLES` en `@juveco/shared/roles` (lo usan el switch y
   `grantAccessSchema` del server).
