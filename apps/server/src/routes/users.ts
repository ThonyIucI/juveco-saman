import { createDb } from "@juveco/db";
import { authUsers } from "@juveco/db/schema/auth";
import { activityItems } from "@juveco/db/schema/activity-items";
import { activityIncomes } from "@juveco/db/schema/activity-incomes";
import { activityPrizes } from "@juveco/db/schema/activity-prizes";
import { contributions } from "@juveco/db/schema/contributions";
import { dwellings } from "@juveco/db/schema/dwellings";
import { families, familyMembers } from "@juveco/db/schema/families";
import { organizations } from "@juveco/db/schema/organizations";
import { userProfiles } from "@juveco/db/schema/user-profiles";
import { users } from "@juveco/db/schema/users";
import { isIsoDate } from "@juveco/shared/dates";
import { neighborhoodOf } from "@juveco/shared/neighborhoods";
import { PERSON_NAME_MAX_LENGTH, fullName, upperCaseName } from "@juveco/shared/people";
import { PHONE_INVALID_MESSAGE, onlyDigits, phoneError } from "@juveco/shared/phones";
import {
  DOCUMENT_NUMBER_INVALID_MESSAGE,
  type IPersonMatchResource,
  isValidDocumentNumber,
} from "@juveco/shared/user-profiles";
import { EUserRole, type TUserRole } from "@juveco/shared/roles";
import type { IUserDetailResource, IUserResource } from "@juveco/shared/users";
import { and, asc, eq, inArray, isNull, like, or, sql } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";

import type { TAppEnv } from "../lib/app-env";
import { badRequest, conflict, forbidden, notFound } from "../lib/errors";
import { lookupDocument } from "../lib/document-lookup";
import { dwellingCodeOf } from "../lib/dwelling-resources";
import { findUserByDocument, loadUserProfile } from "../lib/user-profiles";
import { userProfileSchema } from "../lib/user-profile-input";
import { firstNameSchema, personExtraFields, personSchema } from "../lib/person-input";
import { createPersonRecord, updatePersonRecord } from "../lib/person-records";
import { toPhoneResource } from "../lib/phone-input";
import { ok } from "../lib/response";
import {
  assertEmailAvailable,
  editAccessSchema,
  grantAccessSchema,
  grantLogin,
  revokeLogin,
  updateLogin,
} from "../lib/user-access";
import { validateJson } from "../lib/validator";
import { requireAuth, requireSuperadmin } from "../middleware/require-role";
import { assertNeighborhoodInScope, filterInScope, placeScopeOf, requireInScope } from "../lib/place-scope";

export const USER_ROUTES = {
  USERS: "/users",
  /* Antes de `USER`: «matches» no es un id. */
  MATCHES: "/users/matches",
  DOCUMENT_LOOKUP: "/users/document-lookup",
  USER: "/users/:id",
  USER_ACCESS: "/users/:id/access",
} as const;

const USER_NOT_FOUND = "No encontramos ese usuario.";
const NO_CHANGES_MESSAGE = "No hay cambios para guardar.";
const MATCHES_QUERY_MESSAGE = "Indica el DNI, el celular, o los nombres y el apellido paterno.";
const MAX_MATCHES = 5;

/* `access` es opcional: con él, la persona se crea ya con su login (solo el superadmin). */
const createUserSchema = personSchema.extend({
  access: grantAccessSchema.optional(),
});

/* `access` solo lo manda el superadmin: `null` quita el acceso; con correo lo da o lo cambia. */
const updateUserSchema = z
  .object({
    firstName: firstNameSchema.optional(),
    ...personExtraFields,
    details: userProfileSchema.optional(),
    access: editAccessSchema,
  })
  .refine((body) => Object.values(body).some((value) => value !== undefined), {
    message: NO_CHANGES_MESSAGE,
  });

interface IRequester {
  id: string;
  role: TUserRole;
}

/* Solo el superadmin, y nunca sobre sí mismo ni sobre otro superadmin. */
const assertCanEditAccess = (requester: IRequester, target: TUserRow) => {
  if (requester.role !== EUserRole.SUPERADMIN) {
    throw forbidden("Solo el superadmin puede cambiar el acceso a la app.");
  }
  if (target.id === requester.id || target.role === EUserRole.SUPERADMIN) {
    throw forbidden("El acceso del superadmin no se cambia desde la app.");
  }
};

type TDb = ReturnType<typeof createDb>;
type TUserRow = typeof users.$inferSelect;

/* Por el barrio de la persona: un brigadista con pueblos asignados solo toca a la gente de ellos. */
const userInScope = requireInScope(
  async (id) =>
    (await createDb().select({ neighborhoodId: users.neighborhoodId }).from(users).where(eq(users.id, id)).get())
      ?.neighborhoodId,
);

const toUserResource = (row: TUserRow, email: string | null): IUserResource => ({
  id: row.id,
  firstName: row.firstName,
  paternalLastName: row.paternalLastName,
  maternalLastName: row.maternalLastName,
  neighborhood: neighborhoodOf(row.neighborhoodId),
  phone: toPhoneResource(row),
  whatsappUsername: row.whatsappUsername,
  note: row.note,
  role: row.role,
  populatedCenterIds: row.populatedCenterIds,
  email,
  createdAt: row.createdAt.toISOString(),
});

/* La persona con el correo de su login, si tiene. */
const findUser = async (db: TDb, id: string) => {
  const row = await db
    .select({ user: users, email: authUsers.email })
    .from(users)
    .leftJoin(authUsers, eq(authUsers.userId, users.id))
    .where(eq(users.id, id))
    .get();
  if (!row) {
    throw notFound(USER_NOT_FOUND);
  }
  return row;
};

type TMatchWithoutDwelling = Omit<IPersonMatchResource, "dwellingCode">;

const toMatchResource = (row: TUserRow, documentNumber: string | null): TMatchWithoutDwelling => ({
  id: row.id,
  firstName: row.firstName,
  paternalLastName: row.paternalLastName,
  maternalLastName: row.maternalLastName,
  documentNumber,
});

/*
  La vivienda donde ya está cada una (Thony, 2026-12-14): en el aviso de nombre repetido se elige
  «Es esta persona», y si ya integra otra familia hay que saberlo antes de guardar.
*/
const withDwellingCodes = async (db: TDb, matches: TMatchWithoutDwelling[]): Promise<IPersonMatchResource[]> => {
  if (matches.length === 0) {
    return [];
  }
  const rows = await db
    .select({ userId: familyMembers.userId, dwelling: dwellings })
    .from(familyMembers)
    .innerJoin(families, eq(families.id, familyMembers.familyId))
    .innerJoin(dwellings, eq(dwellings.id, families.dwellingId))
    .where(inArray(familyMembers.userId, matches.map((match) => match.id)));
  const codeByUser = new Map(rows.map((row) => [row.userId, dwellingCodeOf(row.dwelling)]));
  return matches.map((match) => ({ ...match, dwellingCode: codeByUser.get(match.id) ?? null }));
};

const collapseSpaces = (value: string | undefined) => (value ?? "").trim().replace(/\s+/g, " ");

/* Quién ya tiene ese DNI: a lo sumo uno. */
const matchesByDocument = async (db: TDb, documentNumber: string, exceptId?: string) => {
  const row = await findUserByDocument(db, documentNumber);
  return row && row.user.id !== exceptId ? [toMatchResource(row.user, documentNumber)] : [];
};

/* Quién ya tiene ese celular: a lo sumo uno (el número no se repite). */
const matchesByPhone = async (db: TDb, phone: { countryPrefix: string; number: string }, exceptId?: string) => {
  const row = await db
    .select({ user: users, documentNumber: userProfiles.documentNumber })
    .from(users)
    .leftJoin(userProfiles, eq(userProfiles.userId, users.id))
    .where(and(eq(users.countryPrefix, phone.countryPrefix), eq(users.phone, phone.number)))
    .get();
  return row && row.user.id !== exceptId ? [toMatchResource(row.user, row.documentNumber)] : [];
};

interface INameMatchQuery {
  firstName: string;
  paternalLastName: string;
  maternalLastName: string;
  /** «AAAA-MM-DD» o vacío. */
  birthDate: string;
}

/* `%` y `_` son comodines de LIKE: en un nombre no van. */
const withoutWildcards = (value: string) => value.replace(/[%_]/g, "");

/*
  Los nombres coinciden si son iguales o si uno es el primero del otro: «ROSA» y «ROSA MARIA».
  Se guardan en mayúscula: se compara igual. `lower()` de SQLite no toca tildes ni «ñ».
*/
const firstNameMatches = (firstName: string) => {
  const name = withoutWildcards(upperCaseName(firstName));
  return or(
    eq(users.firstName, name),
    like(users.firstName, `${name} %`),
    sql`${name} LIKE ${users.firstName} || ' %'`,
  );
};

/*
  Quiénes podrían ser la misma persona por el nombre: mismos nombres y apellido paterno. El materno
  y la fecha de nacimiento, si se escribieron, descartan a quien tiene otro (si no los tiene, cuenta).
*/
const matchesByName = async (db: TDb, person: INameMatchQuery, exceptId?: string) => {
  const maternal = person.maternalLastName ? upperCaseName(person.maternalLastName) : null;
  const rows = await db
    .select({ user: users, documentNumber: userProfiles.documentNumber })
    .from(users)
    .leftJoin(userProfiles, eq(userProfiles.userId, users.id))
    .where(
      and(
        firstNameMatches(person.firstName),
        eq(users.paternalLastName, upperCaseName(person.paternalLastName)),
        maternal ? or(isNull(users.maternalLastName), eq(users.maternalLastName, maternal)) : undefined,
        person.birthDate
          ? or(isNull(userProfiles.birthDate), eq(userProfiles.birthDate, person.birthDate))
          : undefined,
      ),
    )
    .limit(MAX_MATCHES + 1);
  return rows
    .filter((row) => row.user.id !== exceptId)
    .slice(0, MAX_MATCHES)
    .map((row) => toMatchResource(row.user, row.documentNumber));
};

/**
 * Usuarios: todas las personas de Juveco. Administradores y brigadistas los registran, editan
 * y eliminan; solo el superadmin da acceso a la app y elige el rol.
 */
export const userRoutes = new Hono<TAppEnv>()
  /* Un brigadista con pueblos asignados ve solo a la gente de esos pueblos (Thony, 2026-12-10). */
  .get(USER_ROUTES.USERS, requireAuth, async (context) => {
    const rows = await createDb()
      .select({ user: users, email: authUsers.email })
      .from(users)
      .leftJoin(authUsers, eq(authUsers.userId, users.id))
      .orderBy(asc(sql`lower(${users.firstName})`));
    return ok(
      context,
      filterInScope(placeScopeOf(context), rows, (row) => row.user.neighborhoodId).map((row) =>
        toUserResource(row.user, row.email),
      ),
    );
  })

  /*
    Duplicados en el servidor, una búsqueda a la vez: por `documentNumber`; por `countryPrefix` +
    `phone`; o por `firstName` + `paternalLastName` (con `maternalLastName` y `birthDate` si se
    escribieron). `exceptId` excluye a la persona que se está editando.
  */
  .get(USER_ROUTES.MATCHES, requireAuth, async (context) => {
    const db = createDb();
    const query = context.req.query();
    const exceptId = query.exceptId || undefined;

    const documentNumber = collapseSpaces(query.documentNumber);
    if (documentNumber) {
      if (!isValidDocumentNumber(documentNumber)) {
        throw badRequest(DOCUMENT_NUMBER_INVALID_MESSAGE);
      }
      return ok(context, await withDwellingCodes(db, await matchesByDocument(db, documentNumber, exceptId)));
    }

    const phone = { countryPrefix: onlyDigits(query.countryPrefix ?? ""), number: onlyDigits(query.phone ?? "") };
    if (phone.number) {
      if (phoneError(phone.countryPrefix, phone.number)) {
        throw badRequest(PHONE_INVALID_MESSAGE);
      }
      return ok(context, await withDwellingCodes(db, await matchesByPhone(db, phone, exceptId)));
    }

    const firstName = collapseSpaces(query.firstName);
    const paternalLastName = collapseSpaces(query.paternalLastName);
    const maternalLastName = collapseSpaces(query.maternalLastName);
    const birthDate = collapseSpaces(query.birthDate);
    const isNameTooLong = [firstName, paternalLastName, maternalLastName].some(
      (value) => value.length > PERSON_NAME_MAX_LENGTH,
    );
    if (!firstName || !paternalLastName || isNameTooLong || (birthDate !== "" && !isIsoDate(birthDate))) {
      throw badRequest(MATCHES_QUERY_MESSAGE);
    }
    const nameMatches = await matchesByName(db, { firstName, paternalLastName, maternalLastName, birthDate }, exceptId);
    return ok(context, await withDwellingCodes(db, nameMatches));
  })

  /* Autocompletar con el DNI (RENIEC vía id-pos). `null` si no se encontró o no está configurado. */
  .get(USER_ROUTES.DOCUMENT_LOOKUP, requireAuth, async (context) => {
    const documentNumber = collapseSpaces(context.req.query("documentNumber"));
    if (!isValidDocumentNumber(documentNumber)) {
      throw badRequest(DOCUMENT_NUMBER_INVALID_MESSAGE);
    }
    return ok(context, await lookupDocument(documentNumber));
  })

  .get(USER_ROUTES.USER, requireAuth, userInScope, async (context) => {
    const db = createDb();
    const id = context.req.param("id");
    const row = await findUser(db, id);
    const resource: IUserDetailResource = {
      ...toUserResource(row.user, row.email),
      details: await loadUserProfile(db, id),
    };
    return ok(context, resource);
  })

  .post(USER_ROUTES.USERS, requireAuth, validateJson(createUserSchema), async (context) => {
    const { access, ...body } = context.req.valid("json");
    assertNeighborhoodInScope(placeScopeOf(context), body.neighborhoodId);
    const db = createDb();

    if (access && context.var.user.role !== EUserRole.SUPERADMIN) {
      throw forbidden("Solo el superadmin puede dar acceso a la app.");
    }
    if (access) {
      await assertEmailAvailable(db, access.email);
    }
    const created = await createPersonRecord(db, body);

    if (!access) {
      return ok(context, toUserResource(created, null), 201);
    }

    /* Sin login la persona no debe quedar a medias: si falla, se deshace el alta. */
    try {
      const withAccess = await grantLogin({ db, auth: context.var.auth, person: created, access });
      return ok(context, toUserResource(withAccess, access.email), 201);
    } catch (error) {
      await db.delete(users).where(eq(users.id, created.id));
      throw error;
    }
  })

  .patch(USER_ROUTES.USER, requireAuth, userInScope, validateJson(updateUserSchema), async (context) => {
    const id = context.req.param("id");
    const { access, ...body } = context.req.valid("json");
    /* Tampoco se la puede mudar a un pueblo que no es suyo. */
    if (body.neighborhoodId !== undefined) {
      assertNeighborhoodInScope(placeScopeOf(context), body.neighborhoodId);
    }
    const db = createDb();

    const current = await findUser(db, id);
    if (access !== undefined) {
      assertCanEditAccess(context.var.user, current.user);
    }
    if (access && !current.email && !access.password) {
      throw badRequest("Ingresa la contraseña para darle acceso.");
    }
    if (access) {
      await assertEmailAvailable(db, access.email, id);
    }

    const person = await updatePersonRecord(db, current.user, body);

    if (access === undefined) {
      return ok(context, toUserResource(person, current.email));
    }
    if (access === null) {
      return ok(context, toUserResource(await revokeLogin(db, id), null));
    }
    if (!current.email) {
      const withAccess = await grantLogin({
        db,
        auth: context.var.auth,
        person,
        access: {
          role: access.role ?? EUserRole.ADMIN,
          email: access.email,
          password: access.password!,
          populatedCenterIds: access.populatedCenterIds ?? [],
        },
      });
      return ok(context, toUserResource(withAccess, access.email));
    }
    const updated = await updateLogin({
      db,
      auth: context.var.auth,
      personId: id,
      email: access.email,
      password: access.password,
      role: access.role,
      populatedCenterIds: access.populatedCenterIds,
    });
    return ok(context, toUserResource(updated, access.email));
  })

  /* Quien entra a la app no se borra desde acá: primero habría que quitarle el acceso. */
  .delete(USER_ROUTES.USER, requireAuth, userInScope, async (context) => {
    const id = context.req.param("id");
    const db = createDb();

    const current = await findUser(db, id);
    if (current.user.role !== EUserRole.USER) {
      throw forbidden("No se puede eliminar a quien entra a la app: primero quítale el acceso.");
    }
    /* Sin esto, la llave foránea de lo vendido responde un 500 sin explicación. */
    const boughtItem = await db
      .select({ id: activityItems.id })
      .from(activityItems)
      .where(eq(activityItems.buyerId, id))
      .get();
    if (boughtItem) {
      throw conflict(`«${fullName(current.user)}» compró en una actividad: primero cambia el comprador o elimina esa venta.`);
    }
    const donatedPrize = await db
      .select({ id: activityPrizes.id })
      .from(activityPrizes)
      .where(eq(activityPrizes.donorId, id))
      .get();
    if (donatedPrize) {
      throw conflict(`«${fullName(current.user)}» donó un premio: primero cambia el donante o elimina ese premio.`);
    }
    const delivery = await db
      .select({ id: activityIncomes.id })
      .from(activityIncomes)
      .where(eq(activityIncomes.deliveredById, id))
      .get();
    if (delivery) {
      throw conflict(`«${fullName(current.user)}» hizo una entrega en una actividad: primero elimina esa entrega.`);
    }
    /*
      Quien sigue un oficio o recibe un aporte es de la directiva, y a ellos no se los elimina
      desde acá (rol distinto de USER, arriba). Basta con quien apoya y quien tiene un negocio.
    */
    const contribution = await db
      .select({ id: contributions.id })
      .from(contributions)
      .where(eq(contributions.userId, id))
      .get();
    if (contribution) {
      throw conflict(`«${fullName(current.user)}» tiene aportes en un proyecto: primero elimina esos aportes.`);
    }
    const organization = await db
      .select({ name: organizations.name })
      .from(organizations)
      .where(eq(organizations.ownerUserId, id))
      .get();
    if (organization) {
      throw conflict(`«${fullName(current.user)}» está a cargo de «${organization.name}»: primero elimina ese negocio.`);
    }
    const familyMember = await db
      .select({ id: familyMembers.id })
      .from(familyMembers)
      .where(eq(familyMembers.userId, id))
      .get();
    if (familyMember) {
      throw conflict(`«${fullName(current.user)}» integra una familia del padrón: primero quítala de su familia.`);
    }
    await db.delete(users).where(eq(users.id, id));

    return ok(context, { id });
  })

  /**
   * Da acceso a la app: crea su login (correo + contraseña) con el rol elegido (administrador o
   * brigadista). Solo el superadmin, y solo a quien todavía no tiene acceso.
   */
  .post(
    USER_ROUTES.USER_ACCESS,
    requireSuperadmin,
    validateJson(grantAccessSchema),
    async (context) => {
      const id = context.req.param("id");
      /* Con los pueblos del brigadista: sin ellos, el acceso quedaba abierto a todos. */
      const access = context.req.valid("json");
      const db = createDb();

      const current = await findUser(db, id);
      if (current.email) {
        throw conflict(`«${fullName(current.user)}» ya tiene acceso.`);
      }
      await assertEmailAvailable(db, access.email);

      const updated = await grantLogin({
        db,
        auth: context.var.auth,
        person: current.user,
        access,
      });

      return ok(context, toUserResource(updated, access.email));
    },
  );
