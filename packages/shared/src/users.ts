import type { INeighborhood, TPopulatedCenterId } from "./neighborhoods";
import type { IPersonInput } from "./people";
import type { IUserProfile } from "./user-profiles";
import type { TUserRole } from "./roles";

/** Una persona tal como la devuelve la API. Nunca incluye la contraseña. */
export interface IUserResource extends Omit<IPersonInput, "neighborhoodId"> {
  id: string;
  /** El barrio resuelto desde las constantes; `null` si no tiene. */
  neighborhood: INeighborhood | null;
  role: TUserRole;
  /** Solo del brigadista: los centros poblados en los que trabaja; vacío es todos. */
  populatedCenterIds: TPopulatedCenterId[];
  /** El correo con el que entra; `null` si no tiene acceso. */
  email: string | null;
  createdAt: string;
}

/** El detalle de una persona (`GET /users/:id`): suma los datos del censo. */
export interface IUserDetailResource extends IUserResource {
  details: IUserProfile;
}

export const USER_MIN_PASSWORD_LENGTH = 8;
