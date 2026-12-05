// De dónde viene cada interacción con un producto (ProductEvent.source).
// Debe coincidir con frontend/src/utils/interactionSources.ts. Un valor desconocido se guarda como null,
// así una versión vieja del frontend no pierde el evento.
export const INTERACTION_SOURCES = [
  "explore-nuevas-llegadas", // portada: carrusel "Nuevas llegadas"
  "explore-marca-semana",    // portada: "Marca de la semana"
  "explore-ofertas",         // portada: carrusel "Últimas ofertas"
  "explore-tendencia",       // portada: carrusel "En tendencia"
  "explore-todos",           // portada: grid "Todos los productos"
  "feed",                    // /explore
  "busqueda",                // /search
  "relacionados",            // "Te puede interesar" en la página de producto
  "favoritos",               // lista por defecto "Favoritos"
  "lista",                   // listas creadas por el usuario
  "vistos-recientemente",    // lista "Vistos Recientemente"
  "compartido",              // link del botón Compartir (?src=compartido)
  "alerta-precio",           // correo de bajada de precio (?src=alerta-precio)
  "directo",                 // link escrito a mano, de otro sitio o sin origen conocido
  "catalogo-cards",          // /cards, herramienta de desarrollo
] as const;

export type InteractionSource = typeof INTERACTION_SOURCES[number];

export const isInteractionSource = (value: unknown): value is InteractionSource =>
  typeof value === "string" && (INTERACTION_SOURCES as readonly string[]).includes(value);
