// Recalcula Product.deal (la "oferta real", reglas en utils/deals) a partir del historial de precios.
// Corre al final del scrape de cada marca y una vez al día para todo el catálogo, porque las
// ofertas también vencen con el paso del tiempo. Ver docs/OFERTAS.md.
import type { AnyBulkWriteOperation, FilterQuery } from "mongoose";
import Product, { type IProduct } from "../models/Product";
import PriceHistory from "../models/PriceHistory";
import { getTrackedPrice } from "../utils/priceTracking";
import { computeDeal, isSameDeal, type Deal, type DealRow } from "../utils/deals";

const BATCH_SIZE = 1000;

export type DealRefreshStats = { checked: number; changed: number; active: number };

/** Recalcula las ofertas de los productos que cumplan `filter` (todos por defecto). Solo escribe las que cambian. */
export async function refreshDeals(filter: FilterQuery<IProduct> = {}, now = new Date()): Promise<DealRefreshStats> {
  const products = await Product.find(
    filter,
    { price: 1, variants: 1, inStock: 1, isActive: 1, createdAt: 1, deal: 1 }
  ).lean();
  if (!products.length) return { checked: 0, changed: 0, active: 0 };

  // Todo el historial de estos productos en una consulta: son pocas filas por producto.
  const rows = await PriceHistory.find(
    { product: { $in: products.map((p) => p._id) } },
    { _id: 0, product: 1, price: 1, comparePrice: 1, recordedAt: 1 }
  ).lean();
  const rowsByProduct = new Map<string, DealRow[]>();
  for (const row of rows) {
    const key = String(row.product);
    const list = rowsByProduct.get(key) ?? [];
    list.push(row);
    rowsByProduct.set(key, list);
  }

  let changed = 0;
  let active = 0;
  let ops: AnyBulkWriteOperation<IProduct>[] = [];
  const flush = async () => {
    if (!ops.length) return;
    await Product.bulkWrite(ops, { ordered: false });
    ops = [];
  };

  for (const product of products) {
    const deal: Deal | null = computeDeal({
      rows: rowsByProduct.get(String(product._id)) ?? [],
      current: getTrackedPrice(product.variants, product.price),
      available: product.isActive !== false && product.inStock !== false,
      createdAt: (product as { createdAt?: Date }).createdAt ?? null,
      now,
    });
    if (deal) active++;

    // `deal` ausente (nunca calculado) también se escribe, como null si no hay oferta.
    if (product.deal !== undefined && isSameDeal(product.deal, deal)) continue;
    changed++;
    ops.push({
      updateOne: {
        filter: { _id: product._id },
        update: { $set: { deal } },
        timestamps: false, // no es un cambio del producto, no debe mover updatedAt
      },
    });
    if (ops.length >= BATCH_SIZE) await flush();
  }
  await flush();

  return { checked: products.length, changed, active };
}
