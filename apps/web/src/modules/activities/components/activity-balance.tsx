import { Skeleton } from "@juveco/ui/components/skeleton";
import { cn } from "@juveco/ui/lib/utils";
import type { IActivityBalance } from "@juveco/shared/activity-expenses";
import { formatSoles } from "@juveco/shared/money";

import { DetailSection } from "@/common/components/detail-section";
import { FADE_IN_CLASS } from "@/common/constants/motion";

interface IActivityBalanceProps {
  /** `null` mientras carga. */
  balance: IActivityBalance | null;
  /** El renglón de lo vendido: «Venta de bingos» (sale del tipo de actividad). */
  salesLabel?: string;
}

interface IBalanceLine {
  label: string;
  current: number;
  expected: number;
  /** Se resta: va con «−». */
  isDeduction?: boolean;
}

const SKELETON_ROWS = 4;

/**
 * Balance de la actividad (acordado 2026-11-07): ingresos menos premios comprados y gastos,
 * con lo ya cobrado («Actual») y con lo que entraría si todos pagan. Los premios donados no
 * restan: solo se cuentan.
 */
export default function ActivityBalance({ balance, salesLabel = "Ventas" }: IActivityBalanceProps) {
  if (!balance) {
    return (
      <DetailSection title="Balance" isBordered>
        <div className="space-y-2">
          {Array.from({ length: SKELETON_ROWS }, (_, index) => (
            <Skeleton key={index} className="h-6 w-full rounded-md" />
          ))}
        </div>
      </DetailSection>
    );
  }

  /*
    Con entregas del equipo («Venta de bingos») o con ingresos sueltos (inscripciones, ventas del
    día), lo vendido va en su propio renglón.
  */
  const incomeLines: IBalanceLine[] =
    balance.incomes > 0 || balance.isFromDeliveries
      ? [
          {
            label: salesLabel,
            current: balance.collected - balance.incomes,
            expected: balance.expected - balance.incomes,
          },
          ...(balance.incomes > 0
            ? [{ label: "Otros ingresos", current: balance.incomes, expected: balance.incomes }]
            : []),
        ]
      : [{ label: "Ingresos", current: balance.collected, expected: balance.expected }];

  const lines: IBalanceLine[] = [
    ...incomeLines,
    {
      label: "Premios",
      current: balance.purchasedPrizes,
      expected: balance.purchasedPrizes,
      isDeduction: true,
    },
    { label: "Gastos", current: balance.expenses, expected: balance.expenses, isDeduction: true },
  ];

  /* Con entregas no hay «si todos pagan»: solo lo que entró (Thony, 2026-12-08). */
  const isExpectedShown = !balance.isFromDeliveries;

  return (
    <DetailSection title="Balance" isBordered>
      <table className={`w-full text-sm tabular-nums ${FADE_IN_CLASS}`}>
        {isExpectedShown && (
          <thead>
            <tr className="text-muted-foreground">
              <th className="pb-2 text-left font-medium" />
              <th className="pb-2 text-right font-medium">Actual</th>
              <th className="pb-2 text-right font-medium">Esperado</th>
            </tr>
          </thead>
        )}
        <tbody>
          {lines.map(({ label, current, expected, isDeduction }) => (
            <tr key={label}>
              <td className="py-1.5 text-foreground">
                {isDeduction && <span className="text-muted-foreground">− </span>}
                {label}
              </td>
              <td className="py-1.5 text-right text-foreground">{formatSoles(current)}</td>
              {isExpectedShown && <td className="py-1.5 text-right text-foreground">{formatSoles(expected)}</td>}
            </tr>
          ))}
          <tr className="border-t border-border font-heading text-base font-bold">
            <td className="pt-2.5 text-foreground">Ganancia</td>
            <ProfitCell value={balance.currentProfit} />
            {isExpectedShown && <ProfitCell value={balance.expectedProfit} />}
          </tr>
        </tbody>
      </table>

      {balance.donatedPrizeCount > 0 && (
        <p className="pt-3 text-sm text-muted-foreground">
          Además, {balance.donatedPrizeCount === 1 ? "1 premio donado" : `${balance.donatedPrizeCount} premios donados`}{" "}
          que no restan.
        </p>
      )}
    </DetailSection>
  );
}

/* En rojo si se pierde plata: el color no es lo único, el signo también lo dice. */
function ProfitCell({ value }: { value: number }) {
  return (
    <td className={cn("pt-2.5 text-right", value < 0 ? "text-destructive" : "text-foreground")}>
      {value < 0 ? `− ${formatSoles(Math.abs(value))}` : formatSoles(value)}
    </td>
  );
}
