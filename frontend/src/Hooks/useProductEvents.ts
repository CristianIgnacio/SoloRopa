// src/hooks/useProductEvents.ts
import { useRef } from "react"
import createProductEvent from "../services/productEvents"

// type ProductEventType = "view" | "favorite" | "click"

export function useProductEvents(productId?: string) {
  const hasViewedRef = useRef(false)

  const trackView = () => {
    if (!productId) return
    if (hasViewedRef.current) return

    hasViewedRef.current = true
    createProductEvent({productId, type :"view" }).catch(() => {})
  }

  const trackFavorite = () => {
    if (!productId) return
    createProductEvent({productId, type : "favorite"}).catch(() => {})
  }

  const trackUnfavorite = () => {
    if (!productId) return
    createProductEvent({productId, type : "unfavorite"}).catch(() => {})
  }

  // "click" es solo ir a la tienda ("Comprar en tienda"). Abrir una tarjeta ya cuenta como vista
  // desde el QuickView o la página de detalle.
  const trackStoreClick = () => {
    if (!productId) return
    createProductEvent({productId, type : "click"}).catch(() => {})
  }

  return {
    trackView,
    trackFavorite,
    trackUnfavorite,
    trackStoreClick,
  }
}
