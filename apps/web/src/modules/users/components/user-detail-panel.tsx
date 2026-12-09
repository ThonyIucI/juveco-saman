import { Badge } from "@juveco/ui/components/badge";
import { Skeleton } from "@juveco/ui/components/skeleton";
import type { IUserDetailResource, IUserResource } from "@juveco/shared/users";
import { placeLabelOf } from "@juveco/shared/neighborhoods";
import { fullName } from "@juveco/shared/people";
import { countryOfPhone, formatNationalPhone, toFullPhone } from "@juveco/shared/phones";
import { formatWhatsAppUsername } from "@juveco/shared/whatsapp";
import { EUserRole, userRoleLabels } from "@juveco/shared/roles";
import { type IUserProfile, conditionLabelOf, personalDamageLabels } from "@juveco/shared/user-profiles";
import {
  AtSign,
  Cake,
  CalendarDays,
  Hourglass,
  KeyRound,
  Mail,
  MapPin,
  MessageSquareText,
  Phone,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";

import CountryFlag from "@/common/components/country-flag";
import { DetailList, DetailRow, DetailSection } from "@/common/components/detail-section";
import InitialsAvatar, { avatarColorOf } from "@/common/components/initials-avatar";
import RowActions, { type IRowAction } from "@/common/components/row-actions";
import SidePanel from "@/common/components/side-panel";
import WhatsAppButton from "@/common/components/whatsapp-button";
import { formatShortDate } from "@/common/utils/format-date";
import UserOrganizationsSection from "@/modules/contributions/components/user-organizations-section";
import { useGetUser } from "@/modules/users/hooks/use-get-user";

import { GenderChip, ageText } from "./person-card";

/* Editar y eliminar van directos; el resto (dar acceso…) queda en `⋯` (Thony, 2026-11-09). */
const INLINE_ACTION_LABELS = new Set(["Editar", "Eliminar"]);

const withInlineActions = (actions: IRowAction[]): IRowAction[] =>
  actions.map((action) => (INLINE_ACTION_LABELS.has(action.label) ? { ...action, inline: true } : action));

/* Mientras llegan los datos del censo, el valor es una barrita con el alto del texto. */
const VALUE_SKELETON = <Skeleton className="h-4 w-28 rounded-md" />;

interface IUserDetailPanelProps {
  /** El usuario abierto; `null` cierra el panel. */
  user: IUserResource | null;
  /** Las mismas acciones del `⋯` de la lista (dependen del rol de quien mira). */
  buildActions: (user: IUserResource) => IRowAction[];
  /** Los negocios son de la parte de aportes: solo los ve un administrador. */
  canManageOrganizations: boolean;
  onClose: () => void;
}

/**
 * Detalle lateral de una persona, como el de clientes de id-pos (Thony, 2026-11-30):
 *
 * - Arriba: avatar, nombre completo y debajo «Rol | DNI».
 * - Datos principales: WhatsApp (número y usuario), barrio y, al final, la nota.
 * - Datos adicionales: género, fecha de nacimiento, edad y desde cuándo está registrada.
 * - Prioridad: condiciones y su detalle.
 * - Acceso (como en el detalle de equipo de id-pos): solo si entra a la app; rol y correo.
 *
 * La lista no trae los datos del censo: se piden al abrir y otra vez si se edita.
 */
export default function UserDetailPanel({ user, buildActions, canManageOrganizations, onClose }: IUserDetailPanelProps) {
  /* El panel se queda con el último usuario mientras se anima al cerrarse. */
  const [shown, setShown] = useState<IUserResource | null>(user);
  const [detailed, setDetailed] = useState<IUserDetailResource | null>(null);
  const GetUser = useGetUser();

  useEffect(() => {
    if (user) {
      setShown(user);
    }
  }, [user]);

  /* Cambia `user` al abrir otro o al guardar una edición (la lista lo reemplaza): se vuelve a pedir. */
  useEffect(() => {
    if (!user) {
      return;
    }
    const controller = new AbortController();
    GetUser.handler(user.id, controller.signal).then((result) => {
      if (!controller.signal.aborted && result) {
        setDetailed(result);
      }
    });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const current = user ?? shown;
  const details: IUserProfile | null = current && detailed?.id === current.id ? detailed.details : null;
  const isLoadingDetails = details === null;

  /* El dato del censo; mientras llega, la barrita. */
  const detailValue = (value: ReactNode): ReactNode => (isLoadingDetails ? VALUE_SKELETON : value);

  const actions: IRowAction[] = current ? withInlineActions(buildActions(current)) : [];

  const phone = current?.phone ?? null;
  const country = phone ? countryOfPhone(phone.countryPrefix, phone.number) : null;
  const username = current?.whatsappUsername ? formatWhatsAppUsername(current.whatsappUsername) : null;
  const documentNumber = details?.documentNumber ?? null;
  const birthDate = details?.birthDate ?? null;
  const conditions = details?.conditions ?? [];
  const hasAccess = Boolean(current?.email);
  const hasRole = current !== null && current.role !== EUserRole.USER;

  return (
    <SidePanel
      open={user !== null}
      label={current ? `Usuario ${fullName(current)}` : "Usuario"}
      backLabel="Usuarios"
      onClose={onClose}
      actions={
        current && (
          <>
            <WhatsAppButton phone={current.phone} username={current.whatsappUsername} />
            <RowActions actions={actions} isBordered />
          </>
        )
      }
    >
      {current && (
        <div className="space-y-4">
          {/* Como el avatar de id-pos: el nombre completo (baja de línea) y debajo rol | DNI. */}
          <div className="flex items-center gap-3">
            <InitialsAvatar
              name={fullName(current)}
              color={avatarColorOf(fullName(current))}
              className="size-14 shrink-0 text-lg"
            />
            <div className="min-w-0 space-y-1">
              <h2 className="font-heading text-xl font-bold wrap-break-word text-foreground">{fullName(current)}</h2>
              <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                {hasRole && <span className="font-medium">{userRoleLabels[current.role]}</span>}
                {hasRole && (isLoadingDetails || documentNumber) && (
                  <span aria-hidden className="h-3.5 w-px bg-border" />
                )}
                {isLoadingDetails ? (
                  <Skeleton className="h-4 w-24 rounded-md" />
                ) : (
                  documentNumber && (
                    <span>
                      <span className="font-medium">DNI</span> <span className="tabular-nums">{documentNumber}</span>
                    </span>
                  )
                )}
              </div>
            </div>
          </div>

          <DetailSection title="Datos principales">
            <DetailList>
              <DetailRow
                icon={Phone}
                label="Número"
                copy={
                  phone
                    ? {
                        label: "Copiar número",
                        successMessage: "Número copiado",
                        getText: () => toFullPhone(phone.countryPrefix, phone.number),
                      }
                    : undefined
                }
              >
                {phone && country && (
                  <span className="inline-flex items-center gap-2 tabular-nums">
                    <CountryFlag country={country} />
                    {formatNationalPhone(phone.number, country)}
                  </span>
                )}
              </DetailRow>
              <DetailRow
                icon={AtSign}
                label="Usuario"
                copy={
                  username
                    ? { label: "Copiar usuario", successMessage: "Usuario copiado", getText: () => username }
                    : undefined
                }
              >
                {username}
              </DetailRow>
              <DetailRow icon={MapPin} label={placeLabelOf(current.neighborhood?.id ?? null)}>
                {current.neighborhood?.name}
              </DetailRow>
            </DetailList>
            {/* La nota al final de la caja, como los comentarios del cliente en id-pos. */}
            <p className="mt-2 flex items-start gap-2 border-t border-border pt-3 text-sm">
              <MessageSquareText aria-hidden className="mt-0.5 size-4.5 shrink-0 text-muted-foreground" />
              <span className={current.note ? "text-foreground" : "text-muted-foreground"}>
                {current.note ?? "No hay nota"}
              </span>
            </p>
          </DetailSection>

          <DetailSection title="Datos adicionales">
            <DetailList>
              <DetailRow icon={UserRound} label="Género">
                {detailValue(details?.gender ? <GenderChip gender={details.gender} /> : null)}
              </DetailRow>
              <DetailRow icon={Cake} label="F. nacimiento">
                {detailValue(birthDate ? formatShortDate(birthDate) : null)}
              </DetailRow>
              <DetailRow icon={Hourglass} label="Edad">
                {detailValue(birthDate ? ageText(birthDate) : null)}
              </DetailRow>
              <DetailRow icon={CalendarDays} label="Registrado el">
                {formatShortDate(current.createdAt)}
              </DetailRow>
            </DetailList>
          </DetailSection>

          <DetailSection title="Prioridad">
            <DetailList>
              <DetailRow icon={ShieldCheck} label="Condiciones">
                {detailValue(
                  conditions.length > 0 ? (
                    <span className="flex flex-wrap gap-1.5">
                      {conditions.map((condition) => (
                        <Badge key={condition} color="primary">
                          {conditionLabelOf(condition, details ?? {})}
                        </Badge>
                      ))}
                    </span>
                  ) : null,
                )}
              </DetailRow>
              <DetailRow icon={MessageSquareText} label="Detalle">
                {detailValue(details?.conditionNote ?? null)}
              </DetailRow>
              <DetailRow icon={ShieldCheck} label="Daños personales">
                {details?.personalDamage ? personalDamageLabels[details.personalDamage] : "Ninguno"}
              </DetailRow>
            </DetailList>
          </DetailSection>

          {canManageOrganizations && <UserOrganizationsSection userId={current.id} ownerName={fullName(current)} />}

          {hasAccess && (
            <DetailSection title="Acceso">
              <DetailList>
                <DetailRow icon={KeyRound} label="Rol">
                  {userRoleLabels[current.role]}
                </DetailRow>
                <DetailRow
                  icon={Mail}
                  label="Correo"
                  copy={
                    current.email
                      ? { label: "Copiar correo", successMessage: "Correo copiado", getText: () => current.email }
                      : undefined
                  }
                >
                  {current.email}
                </DetailRow>
              </DetailList>
            </DetailSection>
          )}
        </div>
      )}
    </SidePanel>
  );
}
