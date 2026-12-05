// Reglas de "Nuevas llegadas" (portada). Funciones puras, sin BD, para poder probarlas solas.
// La consulta vive en controllers/productController (getNewestProducts).
import { pickWithBrandCap } from "./trending";

const HOUR_MS = 60 * 60 * 1000;

// Lo que el scraper trae durante las primeras horas de una marca es su catálogo de siempre, no
// prendas recién lanzadas: no cuenta como nueva llegada.
export const INITIAL_LOAD_HOURS = 24;
export const NEW_ARRIVALS_MAX_PER_BRAND = 3;
// 0.3 = categoría "otros" (el tag-engine no la reconoció); suelen ser gift cards, packs o productos raros.
export const NEW_ARRIVALS_MIN_CATEGORY_CONFIDENCE = 0.9;

export type NewArrivalCandidate = {
  id: string;
  brand: string;
  createdAt: Date;
  trendingScore: number;
};

/** Hasta cuándo un producto de la marca se considera parte de su carga inicial. */
export function initialLoadEnd(brandFirstSeen: Date): Date {
  return new Date(brandFirstSeen.getTime() + INITIAL_LOAD_HOURS * HOUR_MS);
}

const dayKey = (date: Date) => date.toISOString().slice(0, 10);

/**
 * Más nuevo primero, por día: dentro de un mismo día (un mismo scrape) sube lo que ya tiene interés,
 * en vez de quedar en el orden en que el scraper recorrió la tienda.
 */
export function rankNewArrivals<T extends NewArrivalCandidate>(candidates: T[]): T[] {
  return [...candidates].sort((a, b) =>
    dayKey(b.createdAt).localeCompare(dayKey(a.createdAt))
    || b.trendingScore - a.trendingScore
    || b.createdAt.getTime() - a.createdAt.getTime()
  );
}

/**
 * Reparte los productos para que no salgan dos seguidos de la misma marca mientras se pueda: una vuelta
 * por marca (en el orden en que aparece cada una), respetando el orden dentro de cada marca.
 */
export function interleaveByBrand<T extends { brand: string }>(items: T[]): T[] {
  const queues = new Map<string, T[]>();
  for (const item of items) {
    const queue = queues.get(item.brand);
    if (queue) queue.push(item);
    else queues.set(item.brand, [item]);
  }

  const result: T[] = [];
  while (result.length < items.length) {
    for (const queue of queues.values()) {
      const next = queue.shift();
      if (next) result.push(next);
    }
  }
  return result;
}

/**
 * Elige `limit` productos de `candidates` (ya filtrados) con a lo más NEW_ARRIVALS_MAX_PER_BRAND por marca.
 * Si con el tope no alcanza, completa con `fallback` y, como último recurso, sin tope, para que la
 * sección nunca quede corta. El resultado sale intercalado por marca.
 */
export function selectNewArrivals<T extends NewArrivalCandidate>(
  candidates: T[],
  limit: number,
  fallback: T[] = [],
): T[] {
  const ranked = rankNewArrivals(candidates);
  let picked = pickWithBrandCap(ranked, limit, NEW_ARRIVALS_MAX_PER_BRAND);

  if (picked.length < limit && fallback.length > 0) {
    picked = pickWithBrandCap(rankNewArrivals(fallback), limit, NEW_ARRIVALS_MAX_PER_BRAND, picked);
  }
  if (picked.length < limit) {
    picked = pickWithBrandCap([...ranked, ...rankNewArrivals(fallback)], limit, Infinity, picked);
  }

  return interleaveByBrand(picked);
}
