import { Label } from "@juveco/ui/components/label";
import { Textarea } from "@juveco/ui/components/textarea";
import { cn } from "@juveco/ui/lib/utils";
import { type IActivityResource, activityItemLabels } from "@juveco/shared/activities";
import {
  DELIVERY_AMOUNT_MESSAGE,
  DELIVERY_EMPTY_MESSAGE,
  DELIVERY_ITEM_COUNT_MESSAGE,
  DELIVERY_MAX_ITEM_COUNT,
  DELIVERY_PERSON_REQUIRED_MESSAGE,
  type IActivityDeliveryInput,
  type IActivityDeliveryResource,
  itemsFromAmount,
} from "@juveco/shared/activity-deliveries";
import { formatSoles, parseSoles, roundSoles, toSolesInput } from "@juveco/shared/money";
import { PERSON_NOTE_LENGTH_MESSAGE, PERSON_NOTE_MAX_LENGTH } from "@juveco/shared/people";
import type { IUserResource } from "@juveco/shared/users";
import { useForm, useStore } from "@tanstack/react-form";
import { Banknote } from "lucide-react";
import { useEffect, useRef } from "react";
import z from "zod";

import FieldError from "@/common/components/field-error";
import FormSubmitButtons from "@/common/components/form-submit-buttons";
import YapeIcon from "@/common/components/icons/yape-icon";
import Modal from "@/common/components/modal";
import SolesInput from "@/common/components/soles-input";
import TextField from "@/common/components/text-field";
import { useSaveActivityDelivery } from "@/modules/activities/hooks/use-save-activity-delivery";
import UserSearch from "@/modules/users/components/user-search";

const FORM_ID = "delivery-form";

const INTEGER_PATTERN = /^\d+$/;
const ZERO_PATTERN = /^0+([.,]0{1,2})?$/;

/** Vacío o «0» = 0 (entregó todo por el otro medio); si no, un monto válido. `null` si no se entiende. */
const parseAmount = (input: string): number | null => {
  const text = input.trim();
  if (text === "" || ZERO_PATTERN.test(text)) {
    return 0;
  }
  return parseSoles(text);
};

/** Vacío = no se anotó (`null`); si no, un entero válido. `undefined` si no se entiende. */
const parseCount = (input: string): number | null | undefined => {
  const text = input.trim();
  if (text === "") {
    return null;
  }
  if (!INTEGER_PATTERN.test(text)) {
    return undefined;
  }
  const count = Number(text);
  return count <= DELIVERY_MAX_ITEM_COUNT ? count : undefined;
};

const formSchema = z
  .object({
    deliveredById: z.string().min(1, DELIVERY_PERSON_REQUIRED_MESSAGE),
    itemCount: z.string().refine((value) => parseCount(value) !== undefined, DELIVERY_ITEM_COUNT_MESSAGE),
    yapeAmount: z.string().refine((value) => parseAmount(value) !== null, DELIVERY_AMOUNT_MESSAGE),
    cashAmount: z.string().refine((value) => parseAmount(value) !== null, DELIVERY_AMOUNT_MESSAGE),
    note: z.string().max(PERSON_NOTE_MAX_LENGTH, PERSON_NOTE_LENGTH_MESSAGE),
  })
  .superRefine((value, context) => {
    const yape = parseAmount(value.yapeAmount);
    const cash = parseAmount(value.cashAmount);
    if (yape === 0 && cash === 0) {
      context.addIssue({ code: "custom", path: ["yapeAmount"], message: DELIVERY_EMPTY_MESSAGE });
    }
  });

type TDeliveryFormValues = z.input<typeof formSchema>;

/* Un monto en 0 se deja vacío al editar: se lee mejor que «0.00». */
const toAmountInput = (value: number | undefined) => (value ? toSolesInput(value) : "");

const buildDefaults = (delivery?: IActivityDeliveryResource): TDeliveryFormValues => ({
  deliveredById: delivery?.deliveredBy.id ?? "",
  itemCount: delivery?.itemCount != null ? String(delivery.itemCount) : "",
  yapeAmount: toAmountInput(delivery?.yapeAmount),
  cashAmount: toAmountInput(delivery?.cashAmount),
  note: delivery?.note ?? "",
});

const toPayload = (value: TDeliveryFormValues): IActivityDeliveryInput => ({
  deliveredById: value.deliveredById,
  itemCount: parseCount(value.itemCount) ?? null,
  yapeAmount: parseAmount(value.yapeAmount) ?? 0,
  cashAmount: parseAmount(value.cashAmount) ?? 0,
  note: value.note.trim() || null,
});

interface IDeliveryFormModalProps {
  open: boolean;
  activity: IActivityResource;
  /** Sin entrega: nueva. Con entrega: edición. */
  delivery?: IActivityDeliveryResource;
  /** Las personas para elegir quién entregó. */
  users: IUserResource[];
  onUserCreated: (user: IUserResource) => void;
  onSaved: (delivery: IActivityDeliveryResource) => void;
  onClose: () => void;
}

/**
 * Lo que entregó una persona del equipo (Thony, 2026-12-08): cuánto por Yape y en efectivo (lo que
 * suma) y, si se sabe, cuántas se llevó. Debajo se ve lo entregado y a cuántas equivale; con la
 * cantidad, también lo vendido y lo que no cobró. Sirve para cualquier actividad: los nombres
 * salen de su tipo.
 */
export default function DeliveryFormModal({
  open,
  activity,
  delivery,
  users,
  onUserCreated,
  onSaved,
  onClose,
}: IDeliveryFormModalProps) {
  const SaveActivityDelivery = useSaveActivityDelivery();
  const labels = activityItemLabels[activity.type];

  /* «Crear y seguir creando»: se registran varias personas seguidas, una tras otra. */
  const keepOpenRef = useRef(false);

  const form = useForm({
    defaultValues: buildDefaults(delivery),
    validators: { onSubmit: formSchema },
    onSubmit: async ({ value }) => {
      const saved = await SaveActivityDelivery.handler(activity.id, toPayload(value), delivery);
      if (!saved) {
        return;
      }
      onSaved(saved);
      if (keepOpenRef.current) {
        form.reset(buildDefaults());
        return;
      }
      onClose();
    },
  });

  const isDirty = useStore(form.store, (state) => state.isDirty);
  const values = useStore(form.store, (state) => state.values);
  const count = parseCount(values.itemCount) ?? null;
  const delivered = roundSoles((parseAmount(values.yapeAmount) ?? 0) + (parseAmount(values.cashAmount) ?? 0));
  const sold = count === null ? null : roundSoles(count * activity.defaultPrice);
  const uncollected = sold === null ? 0 : roundSoles(Math.max(sold - delivered, 0));

  useEffect(() => {
    if (open) {
      form.reset(buildDefaults(delivery));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, delivery]);

  return (
    <Modal
      isDirty={isDirty}
      open={open}
      title={delivery ? "Editar entrega" : "Nueva entrega"}
      width="lg"
      onClose={onClose}
      footer={
        <form.Subscribe selector={(state) => state.isSubmitting}>
          {(isSubmitting) => (
            <FormSubmitButtons
              formId={FORM_ID}
              isSubmitting={isSubmitting}
              label={delivery ? "Guardar cambios" : "Registrar"}
              onSubmitAndContinue={
                delivery
                  ? undefined
                  : () => {
                      keepOpenRef.current = true;
                      form.handleSubmit();
                    }
              }
            />
          )}
        </form.Subscribe>
      }
    >
      <form
        id={FORM_ID}
        onSubmit={(event) => {
          event.preventDefault();
          event.stopPropagation();
          keepOpenRef.current = false;
          if (!form.state.isSubmitting) {
            form.handleSubmit();
          }
        }}
        className="space-y-4"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <form.Field name="deliveredById">
            {(field) => (
              <div className="space-y-2">
                <Label htmlFor={field.name}>Quién entregó</Label>
                <UserSearch
                  id={field.name}
                  users={users}
                  value={users.find((user) => user.id === field.state.value) ?? null}
                  isInvalid={field.state.meta.errors.length > 0}
                  onChange={(user) => field.handleChange(user?.id ?? "")}
                  onCreated={onUserCreated}
                />
                <FieldError errors={field.state.meta.errors} />
              </div>
            )}
          </form.Field>

          <form.Field name="itemCount">
            {(field) => (
              <TextField
                id={field.name}
                label={`${capitalize(labels.plural)} que se llevó`}
                isOptional
                inputMode="numeric"
                autoComplete="off"
                maxLength={String(DELIVERY_MAX_ITEM_COUNT).length}
                placeholder="Ingresa cuántas se llevó"
                value={field.state.value}
                errors={field.state.meta.errors}
                onBlur={field.handleBlur}
                onValueChange={field.handleChange}
              />
            )}
          </form.Field>
        </div>

        {/* Montos cortos: en celular también van lado a lado. */}
        <div className="grid grid-cols-2 gap-4">
          <form.Field name="yapeAmount">
            {(field) => (
              <div className="space-y-2">
                <Label htmlFor={field.name} className="flex items-center gap-1.5">
                  <YapeIcon className="h-4" />
                  Por Yape
                </Label>
                <SolesInput
                  id={field.name}
                  placeholder="Ingresa monto"
                  isInvalid={field.state.meta.errors.length > 0}
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={field.handleChange}
                />
                <FieldError errors={field.state.meta.errors} />
              </div>
            )}
          </form.Field>

          <form.Field name="cashAmount">
            {(field) => (
              <div className="space-y-2">
                <Label htmlFor={field.name} className="flex items-center gap-1.5">
                  <Banknote aria-hidden className="size-4 shrink-0 text-success" />
                  En efectivo
                </Label>
                <SolesInput
                  id={field.name}
                  placeholder="Ingresa monto"
                  isInvalid={field.state.meta.errors.length > 0}
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={field.handleChange}
                />
                <FieldError errors={field.state.meta.errors} />
              </div>
            )}
          </form.Field>
        </div>

        {/* Para comparar al momento con lo que dice la persona. */}
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded-lg bg-muted/60 px-4 py-3 text-sm tabular-nums">
          <dt className="text-muted-foreground">Entregado</dt>
          <dd className="text-right font-semibold text-foreground">{formatSoles(delivered)}</dd>
          <dt className="text-muted-foreground">Equivale a</dt>
          <dd className="text-right font-semibold text-foreground">
            {itemsFromAmount(delivered, activity.defaultPrice)} {labels.plural}
          </dd>
          {sold !== null && (
            <>
              <dt className="text-muted-foreground">
                Vendido ({count} × {formatSoles(activity.defaultPrice)})
              </dt>
              <dd className="text-right font-semibold text-foreground">{formatSoles(sold)}</dd>
              <dt className="text-muted-foreground">No cobró</dt>
              <dd className={cn("text-right font-semibold", uncollected > 0 ? "text-destructive" : "text-foreground")}>
                {formatSoles(uncollected)}
              </dd>
            </>
          )}
        </dl>

        <form.Field name="note">
          {(field) => (
            <div className="space-y-2">
              <Label htmlFor={field.name} isOptional>Nota</Label>
              <Textarea
                id={field.name}
                name={field.name}
                rows={3}
                maxLength={PERSON_NOTE_MAX_LENGTH}
                placeholder="Ingresa una nota"
                aria-invalid={field.state.meta.errors.length > 0}
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(event) => field.handleChange(event.target.value)}
                className="min-h-24 rounded-lg border border-field-border bg-field px-4 py-3 dark:bg-field text-sm font-medium focus-visible:ring-4 focus-visible:ring-ring/30 md:text-sm"
              />
              <FieldError errors={field.state.meta.errors} />
            </div>
          )}
        </form.Field>
      </form>
    </Modal>
  );
}

const capitalize = (text: string) => text.charAt(0).toLocaleUpperCase("es") + text.slice(1);
