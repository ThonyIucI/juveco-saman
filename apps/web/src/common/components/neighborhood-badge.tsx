import { Badge } from "@juveco/ui/components/badge";
import { cn } from "@juveco/ui/lib/utils";
import { type INeighborhood, NEIGHBORHOODS, NEIGHBORHOOD_IDS, neighborhoodOf } from "@juveco/shared/neighborhoods";
import { MapPin } from "lucide-react";

/*
  Un color por barrio (acordado 2026-11-07), con la paleta de los segmentos de id-pos: fondo
  pastel y texto oscuro del mismo tono. En modo oscuro, el fondo apagado y el texto claro.
*/
const NEIGHBORHOOD_COLOR_CLASS: Record<string, string> = {
  /* Verde. */
  [NEIGHBORHOOD_IDS.NUEVA_ESPERANZA]: "bg-[#D5F4E2] text-[#1B7943] dark:bg-[#1B7943]/30 dark:text-[#8FE0B0]",
  /* Rojizo ladrillo. */
  [NEIGHBORHOOD_IDS.EL_PATIO]: "bg-[#F8DDD2] text-[#8A3A1C] dark:bg-[#8A3A1C]/35 dark:text-[#F2B39A]",
  /* Dorado. */
  [NEIGHBORHOOD_IDS.RAMON_CASTILLA]: "bg-[#FFEBCC] text-[#663E00] dark:bg-[#8A5A00]/35 dark:text-[#F5CF85]",
  /* Celeste. */
  [NEIGHBORHOOD_IDS.MARIA_AUXILIADORA]: "bg-[#DCEFFB] text-[#1D5E85] dark:bg-[#1D5E85]/35 dark:text-[#9BD3F5]",
  /* Rosado. */
  [NEIGHBORHOOD_IDS.SANTA_ROSA]: "bg-[#FFE6EF] text-[#994E69] dark:bg-[#994E69]/35 dark:text-[#F5B3CB]",
  /* Los otros centros poblados (2026-11-30), con tonos que no se confunden con los de Samán. Lila. */
  [NEIGHBORHOOD_IDS.SAMAN_CHICO]: "bg-[#EBE3FA] text-[#5B3A99] dark:bg-[#5B3A99]/35 dark:text-[#C9B5F2]",
  /* Turquesa. */
  [NEIGHBORHOOD_IDS.LA_NORIA]: "bg-[#D3F2EF] text-[#16665F] dark:bg-[#16665F]/35 dark:text-[#8EDDD4]",
  /* Naranja. */
  [NEIGHBORHOOD_IDS.MONTERON]: "bg-[#FFE3CC] text-[#8A4500] dark:bg-[#8A4500]/35 dark:text-[#F7BE8A]",
  /* Azul pizarra. */
  [NEIGHBORHOOD_IDS.GOLONDRINAS]: "bg-[#DFE5F2] text-[#34497A] dark:bg-[#34497A]/40 dark:text-[#B3C2E6]",
  /* Oliva. */
  [NEIGHBORHOOD_IDS.MALLARES]: "bg-[#E8EDCF] text-[#4F5A16] dark:bg-[#4F5A16]/40 dark:text-[#CDD98F]",
  /* Café (2026-12-08). */
  [NEIGHBORHOOD_IDS.EL_YUCAL]: "bg-[#EFE4DA] text-[#6B4A2E] dark:bg-[#6B4A2E]/40 dark:text-[#DDC3AA]",
  /* Los barrios de La Noria, cada uno con el suyo (Thony, 2026-12-10). Azul rey. */
  [NEIGHBORHOOD_IDS.LN_FUERZA_CELESTE]: "bg-[#DCE4FF] text-[#1E3FA8] dark:bg-[#1E3FA8]/35 dark:text-[#A9BCF7]",
  /* Carmesí. */
  [NEIGHBORHOOD_IDS.LN_ESTRELLA_ROJA]: "bg-[#FDDDE2] text-[#A1182E] dark:bg-[#A1182E]/35 dark:text-[#F5A3B0]",
  /* Fucsia. */
  [NEIGHBORHOOD_IDS.LN_JUVENTUD_UNIDA]: "bg-[#F9DDF3] text-[#8E1F7A] dark:bg-[#8E1F7A]/35 dark:text-[#EBA6DD]",
  /* Mostaza. */
  [NEIGHBORHOOD_IDS.LN_PLAZA]: "bg-[#FFF0C2] text-[#75560A] dark:bg-[#75560A]/40 dark:text-[#EED68A]",
  /* Índigo. */
  [NEIGHBORHOOD_IDS.LN_BARRIO_NORTE]: "bg-[#E4E1FC] text-[#3F3A9E] dark:bg-[#3F3A9E]/40 dark:text-[#BDB8F5]",
};

/* Un barrio nuevo que todavía no tiene color propio toma el de la zona de su pueblo. */
const colorClassOf = (id: string): string | undefined => {
  const own = NEIGHBORHOOD_COLOR_CLASS[id];
  if (own) {
    return own;
  }
  const centerId = neighborhoodOf(id)?.populatedCenterId;
  const zone = NEIGHBORHOODS.find((item) => item.isWholeCenter && item.populatedCenterId === centerId);
  return zone ? NEIGHBORHOOD_COLOR_CLASS[zone.id] : undefined;
};

interface INeighborhoodBadgeProps {
  /** `null`: «Sin barrio» en gris. */
  neighborhood: Pick<INeighborhood, "id" | "name"> | null;
  /** El globito de mapa va solo en las cards; en el select de barrio, sin él (Thony, 2026-11-07). */
  hasIcon?: boolean;
}

/** El barrio de una persona en su color, con el globito de mapa. */
export default function NeighborhoodBadge({ neighborhood, hasIcon = true }: INeighborhoodBadgeProps) {
  if (!neighborhood) {
    return (
      <Badge color="neutral">
        {hasIcon && <MapPin aria-hidden />}
        Sin barrio
      </Badge>
    );
  }

  return (
    <Badge className={cn(colorClassOf(neighborhood.id))}>
      {hasIcon && <MapPin aria-hidden />}
      {neighborhood.name}
    </Badge>
  );
}
