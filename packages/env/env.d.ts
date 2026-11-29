/// <reference types="@cloudflare/workers-types" />

// Bindings y variables del Worker. Deben coincidir con `apps/server/wrangler.jsonc`
// (vars + d1_databases) y con los secrets cargados vía `wrangler secret put`.
export interface CloudflareEnv {
  /** Base D1 (SQLite) — binding `DB` en wrangler.jsonc */
  DB: D1Database;
  /** Secret de firma de sesiones de better-auth (≥ 32 chars) */
  BETTER_AUTH_SECRET: string;
  /** URL pública de la API, p. ej. https://juveco-api.gaiamundo.com */
  BETTER_AUTH_URL: string;
  /** Origen permitido para CORS y cookies, p. ej. https://juveco-saman.gaiamundo.com */
  CORS_ORIGIN: string;
  /** Token para el endpoint interno de seed del superadmin */
  SEED_TOKEN: string;
  /**
   * `"true"` apaga el rate limit de better-auth. **Solo para los tests**, que pueden hacer más
   * de 10 ingresos por archivo. No existe en `wrangler.jsonc` ni en producción.
   */
  DISABLE_RATE_LIMIT?: string;
  /**
   * Consulta de DNI (RENIEC) a través del servicio de identificación de id-pos. Sin estos, la
   * consulta se apaga y los nombres se escriben a mano. URL base: la `IDENTIFICATION` de id-pos.
   */
  IDPOS_IDENTIFICATION_URL?: string;
  /** Cabecera `I-Store` de id-pos, si el servicio la pide. */
  IDPOS_STORE_ID?: string;
  /** Captcha del formulario público (Cloudflare Turnstile). Sin él, el captcha está apagado. Secret. */
  TURNSTILE_SECRET_KEY?: string;
  /** Límite de consultas públicas (DNI, celular) por conexión: `ratelimits` en wrangler.jsonc. */
  PUBLIC_LOOKUP_LIMITER?: RateLimit;
  /**
   * Fotos de las viviendas en Google Drive (decisión 12): OAuth de la cuenta Gmail, permiso
   * `drive.file`. Secrets. Sin ellos, las fotos se apagan y lo demás sigue funcionando.
   */
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  GOOGLE_REFRESH_TOKEN?: string;
  /** Carpeta raíz en Drive. Por defecto «Viviendas»; en local, «Viviendas (pruebas)». */
  DRIVE_ROOT_FOLDER?: string;
}

declare global {
  type Env = CloudflareEnv;
}

declare module "cloudflare:workers" {
  namespace Cloudflare {
    export interface Env extends CloudflareEnv {}
  }
}
