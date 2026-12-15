import type { ICompleteness, ICompletenessGap } from "@juveco/shared/completeness";
import { Button } from "@juveco/ui/components/button";
import { Popover, PopoverContent, PopoverTrigger } from "@juveco/ui/components/popover";
import { cn } from "@juveco/ui/lib/utils";
import { Check, ChevronDown } from "lucide-react";
import { useState } from "react";

import Modal from "@/common/components/modal";

const HOVER_OPEN_DELAY_MS = 150;
const RING_SIZE = 36;
const RING_STROKE = 3.5;
const RING_RADIUS = (RING_SIZE - RING_STROKE) / 2;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;
const LOW_PERCENT = 50;
const FULL_PERCENT = 100;
/* La burbuja muestra los primeros datos y nombres; el resto, en la modal (Thony, 2026-12-13). */
const PREVIEW_LIMIT = 3;

/* El color acompaña al número, nunca va solo: completa en verde, a medias en naranja, poca en rojo. */
const toneOf = (percent: number): string =>
  percent >= FULL_PERCENT ? "text-success" : percent >= LOW_PERCENT ? "text-orange" : "text-destructive-on-muted";

/* Los primeros datos, cada uno con sus primeros nombres. */
const previewOf = (gaps: ICompletenessGap[]): ICompletenessGap[] =>
  gaps.slice(0, PREVIEW_LIMIT).map((gap) => ({ ...gap, names: gap.names.slice(0, PREVIEW_LIMIT) }));

const isCut = (gaps: ICompletenessGap[]): boolean =>
  gaps.length > PREVIEW_LIMIT || gaps.some((gap) => gap.names.length > PREVIEW_LIMIT);

/** Lista numerada y, debajo de cada dato, viñetas con quién lo debe (Thony, 2026-12-13). */
function GapList({ gaps }: { gaps: ICompletenessGap[] }) {
  return (
    <ol className="list-decimal space-y-1.5 pl-5 text-foreground marker:text-muted-foreground">
      {gaps.map((gap) => (
        <li key={gap.label}>
          {gap.names.length === 0 ? (
            gap.label
          ) : (
            <>
              {gap.label} de:
              <ul className="mt-0.5 list-disc pl-4 text-muted-foreground">
                {gap.names.map((name, index) => (
                  <li key={`${name}-${index}`}>{name}</li>
                ))}
              </ul>
            </>
          )}
        </li>
      ))}
    </ol>
  );
}

function Ring({ percent }: { percent: number }) {
  return (
    <>
      <svg aria-hidden width={RING_SIZE} height={RING_SIZE} className={cn("-rotate-90", toneOf(percent))}>
        <circle
          cx={RING_SIZE / 2}
          cy={RING_SIZE / 2}
          r={RING_RADIUS}
          fill="none"
          strokeWidth={RING_STROKE}
          className="stroke-muted"
        />
        <circle
          cx={RING_SIZE / 2}
          cy={RING_SIZE / 2}
          r={RING_RADIUS}
          fill="none"
          stroke="currentColor"
          strokeWidth={RING_STROKE}
          strokeLinecap="round"
          strokeDasharray={RING_LENGTH}
          strokeDashoffset={RING_LENGTH * (1 - percent / FULL_PERCENT)}
        />
      </svg>
      {/* Completa, un check verde en vez del «100%», que no entraba bien (Thony, 2026-12-13). */}
      {percent >= FULL_PERCENT ? (
        <Check aria-hidden className="absolute size-4 text-success" strokeWidth={3} />
      ) : (
        <span className="absolute text-[10px] font-semibold text-foreground tabular-nums">{percent}%</span>
      )}
    </>
  );
}

interface ICompletenessRingProps {
  completeness: ICompleteness;
  /** De qué es, para el encabezado de la modal: «Vivienda SR-0012», «Solicitud S-4F2A9C». */
  subject: string;
  className?: string;
}

/**
 * El avance de una vivienda o solicitud en un círculo con su porcentaje (Thony, 2026-12-13). Lo
 * que falta sale en una burbuja al pasar el mouse y al tocarlo en el celular, con los primeros
 * tres; si hay más, «Ver todo» abre una modal (en celular, desde abajo). Es informativo: no frena
 * nada. El clic no abre la fila.
 */
export default function CompletenessRing({ completeness, subject, className }: ICompletenessRingProps) {
  const { percent, gaps } = completeness;
  const [isPopoverOpen, setIsPopoverOpen] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const label = gaps.length === 0 ? "Ficha completa" : `Ficha al ${percent} %: ver qué falta`;

  const openModal = () => {
    setIsPopoverOpen(false);
    setIsModalOpen(true);
  };

  return (
    /* Los clics de la burbuja y de la modal (aunque vayan en portal) no llegan a la fila. */
    <div className={cn("flex", className)} onClick={(event) => event.stopPropagation()}>
      <Popover open={isPopoverOpen} onOpenChange={setIsPopoverOpen}>
        <PopoverTrigger
          openOnHover
          delay={HOVER_OPEN_DELAY_MS}
          aria-label={label}
          className="relative inline-flex shrink-0 cursor-pointer items-center justify-center rounded-full outline-none focus-visible:ring-4 focus-visible:ring-ring/30"
          style={{ width: RING_SIZE, height: RING_SIZE }}
        >
          <Ring percent={percent} />
        </PopoverTrigger>
        <PopoverContent side="top" align="center" sideOffset={6} className="w-72 max-w-[calc(100vw-2rem)] rounded-xl p-3 text-sm">
          {gaps.length === 0 ? (
            <p className="font-medium text-foreground">Ficha completa</p>
          ) : (
            <>
              <p className="mb-2 font-medium text-foreground">Falta completar</p>
              <GapList gaps={previewOf(gaps)} />
              {isCut(gaps) && (
                <Button type="button" variant="link" className="mt-1 h-auto gap-1 px-0" onClick={openModal}>
                  {/* El chevron delante, como «Más info» (Thony, 2026-12-14). */}
                  <ChevronDown aria-hidden className="size-4" />
                  Ver todo
                </Button>
              )}
            </>
          )}
        </PopoverContent>
      </Popover>

      <Modal
        open={isModalOpen}
        title="Falta completar"
        subtitle={`${subject}: ficha al ${percent} %`}
        width="sm"
        onClose={() => setIsModalOpen(false)}
      >
        <div className="text-sm">
          <GapList gaps={gaps} />
        </div>
      </Modal>
    </div>
  );
}
