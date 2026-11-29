import { env } from "@juveco/env/server";

const TURNSTILE_VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

/**
 * Verifica el token de Cloudflare Turnstile del formulario público. Sin `TURNSTILE_SECRET_KEY`
 * el captcha está apagado y todo pasa (queda solo el límite por IP).
 */
export const verifyCaptcha = async (token: string | undefined, ip: string | null): Promise<boolean> => {
  const secret = env.TURNSTILE_SECRET_KEY;
  if (!secret) {
    return true;
  }
  if (!token) {
    return false;
  }
  const form = new URLSearchParams({ secret, response: token });
  if (ip) {
    form.set("remoteip", ip);
  }
  try {
    const response = await fetch(TURNSTILE_VERIFY_URL, { method: "POST", body: form });
    const result = (await response.json()) as { success?: boolean };
    return result.success === true;
  } catch (error) {
    console.warn("Turnstile no respondió", error);
    return false;
  }
};

/** SHA-256 de la IP en hexadecimal: para contar envíos sin guardar la IP. */
export const hashIp = async (ip: string | null): Promise<string | null> => {
  if (!ip) {
    return null;
  }
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(ip));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
};
