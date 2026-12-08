import { Label } from "@juveco/ui/components/label";
import {
  ELivelihood,
  FAMILY_ACTIVITY_MAX_LENGTH,
  isActivityTypeRequired,
  livelihoodLabels,
} from "@juveco/shared/families";

import FieldError from "@/common/components/field-error";
import TextField from "@/common/components/text-field";
import ToggleChips from "@/common/components/toggle-chips";
import type { TPersonFormApi } from "@/modules/users/components/person-fields";

const LIVELIHOODS_LABEL_ID = "family-livelihoods-label";
const LIVELIHOOD_OPTIONS = Object.values(ELivelihood).map((livelihood) => ({
  value: livelihood,
  label: livelihoodLabels[livelihood],
}));

interface IFamilyLivelihoodFieldsProps {
  form: TPersonFormApi;
}

/**
 * Los medios de vida de la familia (ficha de empadronamiento, 2026-12-01). Van en la ficha del
 * jefe(a), como el contacto alternativo: solo se ven si la persona es jefe(a).
 */
export default function FamilyLivelihoodFields({ form }: IFamilyLivelihoodFieldsProps) {
  return (
    <form.Subscribe selector={(state: { values: { isHead: boolean } }) => state.values.isHead}>
      {(isHead: boolean) =>
        isHead && (
          <div className="space-y-4 border-t border-border pt-4">
            <form.Field name="livelihoods">
              {(field) => (
                <div className="space-y-2">
                  <Label id={LIVELIHOODS_LABEL_ID}>Medios de vida de la familia</Label>
                  <ToggleChips
                    labelledBy={LIVELIHOODS_LABEL_ID}
                    options={LIVELIHOOD_OPTIONS}
                    value={field.state.value}
                    onChange={field.handleChange}
                  />
                  <FieldError errors={field.state.meta.errors} />
                </div>
              )}
            </form.Field>
            {/* Con «Otros» deja de ser opcional: ahí se dice cuál es. */}
            <form.Subscribe selector={(state: { values: { livelihoods: string[] } }) => state.values.livelihoods}>
              {(livelihoods: string[]) => (
                <form.Field name="activityType">
                  {(field) => (
                    <TextField
                      id={field.name}
                      label="Tipo de actividad"
                      isOptional={!isActivityTypeRequired(livelihoods)}
                      autoComplete="off"
                      maxLength={FAMILY_ACTIVITY_MAX_LENGTH}
                      placeholder="Ingresa a qué se dedican (venta de abarrotes, cultivo de arroz…)"
                      value={field.state.value}
                      errors={field.state.meta.errors}
                      onBlur={field.handleBlur}
                      onValueChange={field.handleChange}
                    />
                  )}
                </form.Field>
              )}
            </form.Subscribe>
          </div>
        )
      }
    </form.Subscribe>
  );
}
