import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from "react";

/* El ancho de la hoja A4 horizontal, en píxeles de pantalla (96 por pulgada). */
const SHEET_WIDTH_PX = (297 * 96) / 25.4;

/**
 * Las fichas como van a salir (Thony, 2026-12-13): cada hoja con el ancho real del A4 horizontal y,
 * si la pantalla es más angosta (celular), todo achicado con `zoom` para que entre sin
 * reacomodarse. Quien quiera más detalle hace zoom con los dedos. Al imprimir no se achica.
 */
export default function CensusSheetsPreview({ children }: { children: ReactNode }) {
  const frameRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) {
      return;
    }
    const observer = new ResizeObserver(([entry]) => setZoom(Math.min(1, entry.contentRect.width / SHEET_WIDTH_PX)));
    observer.observe(frame);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={frameRef} className="p-4 print:p-0">
      <div
        style={{ "--sheet-zoom": zoom } as CSSProperties}
        className="mx-auto w-[297mm] space-y-6 text-[11px] text-black [zoom:var(--sheet-zoom)] print:w-auto print:space-y-0 print:[zoom:1]"
      >
        {children}
      </div>
    </div>
  );
}
