// Reglas de "oferta real". Funciones puras, sin BD, para poder probarlas solas. Ver docs/OFERTAS.md.
import { getPriceWindow, type TrackedPrice } from "./priceTracking";

const DAY_MS = 24 * 60 * 60 * 1000;

export const DEAL_MIN_PERCENT = 10;      // menos de un 10% no se muestra como oferta
export const DEAL_MAX_PERCENT = 90;      // más de un 90% suele ser un error de scraping
export const DEAL_MIN_PRICE = 1000;      // un precio menor a $1.000 también
export const DEAL_REFERENCE_DAYS = 30;   // el "antes" es el precio más bajo de los 30 días previos a la rebaja
export const DEAL_MAX_AGE_DAYS = 60;     // una rebaja que dura más que esto ya es el precio normal

export type DealSource = "history" | "store";

export type Deal = {
  price: number;            // precio "desde" rebajado (utils/priceTracking)
  referencePrice: number;   // con qué se compara
  percent: number;          // descuento entero, entre DEAL_MIN_PERCENT y DEAL_MAX_PERCENT
  source: DealSource;       // "history": comprobado con nuestro historial; "store": lo que declara la tienda
  startedAt: Date | null;   // cuándo empezó o bajó por última vez; null si no lo vimos empezar
  activeSince: Date;        // desde cuándo dura (cota inferior si no lo vimos empezar); para que venza
};

export type DealRow = { price: number; comparePrice?: number | null; recordedAt: Date };

export type DealInput = {
  rows: DealRow[];               // historial de precios del producto, en cualquier orden
  current: TrackedPrice | null;  // precio "desde" actual, calculado de las variantes guardadas
  available: boolean;            // activo y con stock
  createdAt?: Date | null;       // cuándo apareció el producto en SoloRopa
  now: Date;
};

type Row = { price: number; comparePrice: number | null; recordedAt: Date; virtual?: boolean };

const onStoreSale = (row: Row) => row.comparePrice !== null && row.comparePrice > row.price;

/** Junta filas seguidas con el mismo precio (las que solo cambiaron comparePrice), dejando la primera. */
export function collapseSamePrice<T extends { price: number }>(rows: T[]): T[] {
  return rows.filter((row, i) => i === 0 || row.price !== rows[i - 1].price);
}

/**
 * ¿El producto está en oferta de verdad? Devuelve el resumen o null.
 *
 * 1. Con 30 días o más de historial antes de la rebaja, manda el historial: el precio tiene que
 *    haber bajado respecto al más bajo de los 30 días previos (si bajó en varios pasos seguidos,
 *    se cuenta desde el primero). El "antes" que declara la tienda se ignora.
 * 2. Con menos historial se acepta el "antes" (comparePrice) de la tienda.
 * 3. En ambos casos: descuento entre 10% y 90%, precio de $1.000 o más, producto disponible y
 *    rebaja de menos de 60 días (si no, es un descuento permanente).
 */
export function computeDeal({ rows, current, available, createdAt, now }: DealInput): Deal | null {
  if (!available || !current || !(current.price >= DEAL_MIN_PRICE)) return null;

  const history: Row[] = rows
    .filter((row) => row.recordedAt <= now)
    .map((row) => ({ price: row.price, comparePrice: row.comparePrice ?? null, recordedAt: row.recordedAt }))
    .sort((a, b) => a.recordedAt.getTime() - b.recordedAt.getTime());

  // El historial debería terminar en el precio actual. Si no (cambio anterior a que guardáramos
  // los cambios de comparePrice), se agrega una fila "virtual": sabemos qué hay, no desde cuándo.
  const last = history[history.length - 1];
  if (!last || last.price !== current.price || last.comparePrice !== current.comparePrice) {
    history.push({ ...current, recordedAt: now, virtual: true });
  }

  const n = history.length;
  const trackedSince = history[0].recordedAt;
  // Si la primera fila es de cuando apareció el producto, lo vimos desde el principio.
  const seenFromStart = !!createdAt && trackedSince.getTime() - createdAt.getTime() <= DAY_MS;

  // Fecha en que empezó la fila i, o null si no la sabemos.
  const startOf = (i: number): Date | null => {
    const row = history[i];
    if (row.virtual) return null;
    if (i === 0 && !seenFromStart) return null;
    return row.recordedAt;
  };
  // Desde cuándo dura, como mínimo: la fila virtual cuenta desde la anterior.
  const activeSinceOf = (i: number): Date =>
    history[i].virtual && i > 0 ? history[i - 1].recordedAt : history[i].recordedAt;

  const finish = (referencePrice: number, source: DealSource, startedAt: Date | null, activeSince: Date): Deal | null => {
    const exact = (1 - current.price / referencePrice) * 100;
    // El margen evita que 9.000 sobre 10.000 quede en 9,9999…%.
    if (exact + 1e-9 < DEAL_MIN_PERCENT || exact > DEAL_MAX_PERCENT) return null;
    if (now.getTime() - activeSince.getTime() > DEAL_MAX_AGE_DAYS * DAY_MS) return null;
    return { price: current.price, referencePrice, percent: Math.round(exact), source, startedAt, activeSince };
  };

  // --- 1. Historial propio ---
  // Índices de filas con cambio de precio; las que solo cambiaron comparePrice no cortan una racha de bajadas.
  const changes = history.map((row, i) => i).filter((i) => i === 0 || history[i].price !== history[i - 1].price);
  let j = changes.length - 1;
  while (j > 0 && history[changes[j - 1]].price > history[changes[j]].price) j--;
  const dropped = j < changes.length - 1;

  if (dropped) {
    const firstDrop = changes[j + 1];
    const lastDrop = changes[changes.length - 1];
    const runStart = history[firstDrop].recordedAt;
    if (trackedSince.getTime() <= runStart.getTime() - DEAL_REFERENCE_DAYS * DAY_MS) {
      const before = collapseSamePrice(history.slice(0, firstDrop));
      const reference = Math.min(...getPriceWindow(before, runStart, DEAL_REFERENCE_DAYS).map((p) => p.price));
      return finish(reference, "history", startOf(lastDrop), activeSinceOf(firstDrop));
    }
  } else if (trackedSince.getTime() <= now.getTime() - DEAL_REFERENCE_DAYS * DAY_MS) {
    // Llevamos 30 días o más y el precio no bajó: el "antes" de la tienda no es real.
    return null;
  }

  // --- 2. Lo que declara la tienda ---
  if (current.comparePrice === null) return null;

  // Primera fila de la racha actual "en oferta según la tienda".
  let k = n - 1;
  while (k > 0 && onStoreSale(history[k - 1])) k--;

  // Lo más reciente entre el inicio de la racha y la última bajada dentro de ella.
  let startedAt = startOf(k);
  for (let i = Math.max(k + 1, 1); i < n; i++) {
    if (history[i].price < history[i - 1].price) startedAt = startOf(i) ?? startedAt;
  }

  return finish(current.comparePrice, "store", startedAt, activeSinceOf(k));
}

/** ¿Cambió algo que haya que guardar? Compara campo a campo (las fechas por valor). */
export function isSameDeal(a: Deal | null | undefined, b: Deal | null | undefined): boolean {
  if (!a || !b) return !a && !b;
  const time = (date: Date | null | undefined) => (date ? new Date(date).getTime() : null);
  return (
    a.price === b.price &&
    a.referencePrice === b.referencePrice &&
    a.percent === b.percent &&
    a.source === b.source &&
    time(a.startedAt) === time(b.startedAt) &&
    time(a.activeSince) === time(b.activeSince)
  );
}
