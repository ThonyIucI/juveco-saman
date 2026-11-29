import { whatsAppUsernameUrl } from "@juveco/shared/whatsapp";

/** Redes de Juveco (pasadas por Thony el 2026-11-25). */
export const FACEBOOK_URL = "https://www.facebook.com/profile.php?id=61574611115953";

export const TIKTOK_USERNAME = "juveco_saman";
export const TIKTOK_URL = `https://www.tiktok.com/@${TIKTOK_USERNAME}`;

/** Dudas sobre el censo: WhatsApp de Thony por su usuario (@gaia_mundo), con el mensaje ya escrito. */
export const CENSUS_HELP_USERNAME = "gaia_mundo";
export const CENSUS_HELP_MESSAGE = "Hola, tengo la siguiente duda sobre el censo:";
export const CENSUS_HELP_URL = `${whatsAppUsernameUrl(CENSUS_HELP_USERNAME)}?text=${encodeURIComponent(CENSUS_HELP_MESSAGE)}`;
