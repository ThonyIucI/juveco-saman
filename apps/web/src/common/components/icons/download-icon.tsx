import type { SVGProps } from "react";

/**
 * Ícono de descarga, el mismo de id-pos (`icons-v2/DownloadIcon`): la flecha que baja a una
 * bandeja. Va con trazo, como los de lucide, y toma el color del texto.
 */
export default function DownloadIcon({ strokeWidth = 1.75, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      {...props}
    >
      <path d="M16.44 8.9C20.04 9.21 21.51 11.06 21.51 15.11V15.24C21.51 19.71 19.72 21.5 15.25 21.5H8.74C4.27 21.5 2.48 19.71 2.48 15.24V15.11C2.48 11.09 3.93 9.24 7.47 8.91" />
      <path d="M12 2V14.88" />
      <path d="M15.35 12.65L12 16L8.65 12.65" />
    </svg>
  );
}
