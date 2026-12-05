// src/utils/discount.ts
import type { Product } from "../Types/Types"

/** Una oferta que empezó hace menos de esto lleva la etiqueta "Nueva". */
export const NEW_DEAL_HOURS = 72

export type Discount = {
  percent: number
  /** Precio rebajado: el "desde" del producto (puede ser menor que product.price). */
  price: number
  /** Precio con que se compara. */
  originalPrice: number
  /** true si la comprobamos con nuestro historial; false si es el "antes" que declara la tienda. */
  verified: boolean
  isNew: boolean
}

/**
 * Oferta real del producto, calculada en el backend (Product.deal), o null.
 * No se calcula aquí a partir de comparePrice: así la card, el detalle y el filtro "En oferta" coinciden.
 */
export function getDiscount(product: Product, now = Date.now()): Discount | null {
  const deal = product.deal
  if (!deal) return null

  const startedAt = deal.startedAt ? new Date(deal.startedAt).getTime() : null
  return {
    percent: deal.percent,
    price: deal.price,
    originalPrice: deal.referencePrice,
    verified: deal.source === "history",
    isNew: startedAt !== null && now - startedAt < NEW_DEAL_HOURS * 60 * 60 * 1000,
  }
}

/** Texto que explica con qué se compara el descuento. */
export function describeDiscount(discount: Discount) {
  return discount.verified
    ? "Comparado con el precio más bajo de los 30 días anteriores a la rebaja"
    : "Comparado con el precio anterior que informa la tienda"
}
