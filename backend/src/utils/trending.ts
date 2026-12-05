// Reglas del puntaje de tendencia. Funciones puras, sin BD, para poder probarlas solas.
// El puntaje mide el interés reciente (últimos 14 días) y lo recalcula services/trending una vez al día.
// Los totales de siempre (viewsCount, clicksCount, favoritesCount) se llevan aparte y no se tocan aquí.

const DAY_MS = 24 * 60 * 60 * 1000;

export const TRENDING_WINDOW_DAYS = 14;     // solo cuentan las interacciones de los últimos 14 días
export const TRENDING_HALF_LIFE_DAYS = 7;   // una interacción de hace 7 días vale la mitad que una de hoy
export const NEW_ARRIVAL_DAYS = 10;         // productos que llegaron hace menos de esto...
export const NEW_ARRIVAL_BOOST = 1.5;       // ...suben un poco si ya tienen interés, para que un drop nuevo aparezca rápido
export const MAX_ANONYMOUS_PER_IP = 10;     // personas sin sesión que cuentan por red, producto, tipo y día

export const TRENDING_WEIGHTS = {
  view: 1,      // abrir el producto (QuickView o página de detalle)
  click: 3,     // "Comprar en tienda": la señal más clara de interés
  favorite: 5,  // guardarlo en favoritos o en una lista
} as const;

export type TrendingSignalType = keyof typeof TRENDING_WEIGHTS;

export type TrendingSignal = {
  productId: string;
  type: TrendingSignalType;
  actor: string;  // userId, visitorId o IP (en ese orden): una misma persona cuenta una vez
  at: Date;
  ip?: string;    // solo en interacciones sin sesión: para el tope por red
};

/** Cuánto vale hoy una interacción de fecha `at`: 1 si es de hoy, 0 si quedó fuera de la ventana. */
export function decayFactor(at: Date, now: Date): number {
  const ageDays = Math.max(0, (now.getTime() - at.getTime()) / DAY_MS);
  if (ageDays > TRENDING_WINDOW_DAYS) return 0;
  return 0.5 ** (ageDays / TRENDING_HALF_LIFE_DAYS);
}

const dayKey = (date: Date) => date.toISOString().slice(0, 10);

/**
 * Puntaje de tendencia por producto. Una persona suma como máximo una vista y un click por producto
 * al día, y un favorito por producto en toda la ventana. Sin sesión, una misma red suma como máximo
 * MAX_ANONYMOUS_PER_IP personas por producto, tipo y día. Solo devuelve productos con puntaje > 0.
 */
export function computeTrendingScores(
  signals: TrendingSignal[],
  now: Date,
  createdAtById: Map<string, Date> = new Map(),
): Map<string, number> {
  const seen = new Set<string>();
  const anonymousPerIp = new Map<string, number>();
  const scores = new Map<string, number>();

  for (const signal of signals) {
    const factor = decayFactor(signal.at, now);
    if (factor === 0) continue;

    const period = signal.type === "favorite" ? "window" : dayKey(signal.at);
    const key = `${signal.productId}|${signal.type}|${signal.actor}|${period}`;
    if (seen.has(key)) continue;
    seen.add(key);

    if (signal.ip) {
      const ipKey = `${signal.productId}|${signal.type}|${signal.ip}|${period}`;
      const count = anonymousPerIp.get(ipKey) ?? 0;
      if (count >= MAX_ANONYMOUS_PER_IP) continue;
      anonymousPerIp.set(ipKey, count + 1);
    }

    const value = TRENDING_WEIGHTS[signal.type] * factor;
    scores.set(signal.productId, (scores.get(signal.productId) ?? 0) + value);
  }

  for (const [productId, score] of scores) {
    const createdAt = createdAtById.get(productId);
    const isNew = createdAt && now.getTime() - createdAt.getTime() <= NEW_ARRIVAL_DAYS * DAY_MS;
    scores.set(productId, Math.round(score * (isNew ? NEW_ARRIVAL_BOOST : 1) * 100) / 100);
  }

  return scores;
}

/**
 * Toma productos ya ordenados de mejor a peor y se queda con `limit`, con a lo más `maxPerBrand`
 * por marca, para que una marca con un drop grande no llene la sección. `alreadyPicked` permite
 * completar una lista existente respetando el mismo tope.
 */
export function pickWithBrandCap<T extends { id: string; brand: string }>(
  candidates: T[],
  limit: number,
  maxPerBrand: number,
  alreadyPicked: T[] = [],
): T[] {
  const picked = [...alreadyPicked];
  const ids = new Set(picked.map((p) => p.id));
  const perBrand = new Map<string, number>();
  for (const p of picked) perBrand.set(p.brand, (perBrand.get(p.brand) ?? 0) + 1);

  for (const candidate of candidates) {
    if (picked.length >= limit) break;
    if (ids.has(candidate.id)) continue;
    const count = perBrand.get(candidate.brand) ?? 0;
    if (count >= maxPerBrand) continue;
    picked.push(candidate);
    ids.add(candidate.id);
    perBrand.set(candidate.brand, count + 1);
  }
  return picked;
}
