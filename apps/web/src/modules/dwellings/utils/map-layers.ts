/*
  Las capas de los mapas de viviendas (el de ubicar una y el de todas). Van aparte, sin importar
  Leaflet, para que los selectores las usen sin bajar el chunk del mapa.
*/
export type TMapLayer = "satellite" | "streets";

/* El máximo real de las imágenes satelitales de Esri en la zona. */
export const MAP_MAX_ZOOM = 19;

export const TILE_LAYERS: Record<TMapLayer, { url: string; attribution: string }> = {
  satellite: {
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    attribution:
      "Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community",
  },
  streets: {
    url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
    attribution: "&copy; <a href=\"https://www.openstreetmap.org/copyright\">OpenStreetMap</a> contributors",
  },
};

export const LAYER_OPTIONS: readonly { value: TMapLayer; label: string }[] = [
  /* Calles primero: sus mosaicos pesan menos y cargan más rápido que el satélite. */
  { value: "streets", label: "Calles" },
  { value: "satellite", label: "Satélite" },
];
