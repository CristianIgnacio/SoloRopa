// Recalcula Product.trendingScore (reglas en utils/trending) con las interacciones de los últimos 14 días.
// Corre una vez al día en el cron (scrape:all) y a mano con `npm run trending:refresh`.
//
// Fuentes:
// - Vistas y clicks: ProductEvent.
// - Favoritos: las listas de favoritos del usuario (Wishlist), no los eventos "favorite". Así un favorito
//   que se quitó deja de contar y nadie puede inflar el puntaje mandando eventos sueltos.
import type { AnyBulkWriteOperation } from "mongoose";
import Product, { type IProduct } from "../models/Product";
import ProductEvent from "../models/ProductEvent";
import Wishlist from "../models/Wishlist";
import { computeTrendingScores, TRENDING_WINDOW_DAYS, type TrendingSignal } from "../utils/trending";

const DAY_MS = 24 * 60 * 60 * 1000;
const BATCH_SIZE = 1000;

export type TrendingRefreshStats = {
  signals: number;  // interacciones distintas dentro de la ventana
  scored: number;   // productos con puntaje > 0
  reset: number;    // productos que vuelven a 0 porque ya no tienen interacciones recientes
  top: { id: string; title: string; score: number }[];
};

async function loadSignals(since: Date): Promise<TrendingSignal[]> {
  // Una fila por persona, producto, tipo y día (el cálculo cuenta una vez al día de todas formas).
  const events = await ProductEvent.aggregate<{
    _id: { productId: unknown; type: "view" | "click"; actor: string; anonymous: boolean };
    at: Date;
    ip: string;
  }>([
    { $match: { createdAt: { $gte: since }, type: { $in: ["view", "click"] } } },
    {
      $group: {
        _id: {
          productId: "$productId",
          type: "$type",
          // La cuenta si hay sesión; si no, el navegador (visitorId); si tampoco, la red.
          actor: { $ifNull: [{ $toString: "$userId" }, "$visitorId", "$ip"] },
          anonymous: { $eq: [{ $ifNull: ["$userId", null] }, null] },
          day: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
        },
        at: { $max: "$createdAt" },
        ip: { $first: "$ip" },
      },
    },
  ]);

  // Las mismas listas que usa el botón de favorito (wishlistController.toggleFavorite).
  const favorites = await Wishlist.aggregate<{ _id: { productId: unknown; userId: unknown }; at: Date }>([
    { $match: { $or: [{ isSystem: false }, { isDefault: true }], "items.addedAt": { $gte: since } } },
    { $unwind: "$items" },
    { $match: { "items.addedAt": { $gte: since } } },
    { $group: { _id: { productId: "$items.productId", userId: "$userId" }, at: { $min: "$items.addedAt" } } },
  ]);

  return [
    ...events.map((e) => ({
      productId: String(e._id.productId),
      type: e._id.type,
      actor: e._id.actor,
      at: e.at,
      ip: e._id.anonymous ? e.ip : undefined,
    })),
    ...favorites.map((f) => ({ productId: String(f._id.productId), type: "favorite" as const, actor: String(f._id.userId), at: f.at })),
  ];
}

/** Recalcula el puntaje de todo el catálogo. Con `dryRun` solo calcula y no escribe nada. */
export async function refreshTrendingScores({ now = new Date(), dryRun = false } = {}): Promise<TrendingRefreshStats> {
  const since = new Date(now.getTime() - TRENDING_WINDOW_DAYS * DAY_MS);
  const signals = await loadSignals(since);

  const productIds = [...new Set(signals.map((s) => s.productId))];
  const products = await Product.find({ _id: { $in: productIds } }, { title: 1, createdAt: 1 }).lean();
  const createdAtById = new Map<string, Date>();
  for (const p of products) {
    const createdAt = (p as { createdAt?: Date }).createdAt;
    if (createdAt) createdAtById.set(String(p._id), createdAt);
  }
  const titleById = new Map(products.map((p) => [String(p._id), p.title]));

  // Descarta interacciones de productos que ya no existen.
  const scores = computeTrendingScores(signals.filter((s) => titleById.has(s.productId)), now, createdAtById);
  const ranked = [...scores].sort((a, b) => b[1] - a[1]);
  const top = ranked.slice(0, 10).map(([id, score]) => ({ id, title: titleById.get(id) ?? "", score }));

  const resetFilter = { trendingScore: { $ne: 0 }, _id: { $nin: [...scores.keys()] } };
  if (dryRun) {
    const reset = await Product.countDocuments(resetFilter);
    return { signals: signals.length, scored: scores.size, reset, top };
  }

  // Recalcular el puntaje no es un cambio del producto: no debe mover updatedAt.
  const { modifiedCount: reset } = await Product.updateMany(resetFilter, { $set: { trendingScore: 0 } }, { timestamps: false });

  let ops: AnyBulkWriteOperation<IProduct>[] = [];
  for (const [id, score] of ranked) {
    ops.push({ updateOne: { filter: { _id: id }, update: { $set: { trendingScore: score } }, timestamps: false } });
    if (ops.length >= BATCH_SIZE) {
      await Product.bulkWrite(ops, { ordered: false });
      ops = [];
    }
  }
  if (ops.length) await Product.bulkWrite(ops, { ordered: false });

  return { signals: signals.length, scored: scores.size, reset, top };
}
