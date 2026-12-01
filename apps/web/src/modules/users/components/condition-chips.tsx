import { EUserCondition, userConditionLabels } from "@juveco/shared/user-profiles";

import ToggleChips from "@/common/components/toggle-chips";

const CONDITION_OPTIONS = Object.values(EUserCondition).map((condition) => ({
  value: condition,
  label: userConditionLabels[condition],
}));

interface IConditionChipsProps {
  /** El id del `Label` que nombra al grupo. */
  labelledBy: string;
  value: readonly string[];
  onChange: (value: string[]) => void;
}

/** Condiciones de prioridad de una persona: se prenden y se apagan, se puede elegir varias. */
export default function ConditionChips({ labelledBy, value, onChange }: IConditionChipsProps) {
  return <ToggleChips labelledBy={labelledBy} options={CONDITION_OPTIONS} value={value} onChange={onChange} />;
}
