// src/hooks/useProductEvents.ts
// Registra interacciones con un producto. Cada evento lleva el id anónimo del navegador y el origen:
// el de la sección que envuelve al componente (InteractionSourceSection), o el que se pase explícito.
import { useRef } from "react"
import createProductEvent, { type ProductEventType } from "../services/productEvents"
import { useInteractionSource } from "./useInteractionSource"
import { getVisitorId } from "../utils/visitorId"
import type { InteractionSource } from "../utils/interactionSources"

type SourceOverride = InteractionSource | null | undefined

export function useProductEvents(productId?: string) {
  const sectionSource = useInteractionSource()
  // El producto cuya vista ya se registró: el QuickView y la página de detalle muestran varios
  // productos seguidos con el mismo hook, y cada uno debe contar su vista.
  const viewedRef = useRef<string | null>(null)

  const send = (type: ProductEventType, source: SourceOverride) => {
    if (!productId) return
    createProductEvent({
      productId,
      type,
      source: source === undefined ? sectionSource : source,
      visitorId: getVisitorId(),
    }).catch(() => {})
  }

  const trackView = (source?: SourceOverride) => {
    if (!productId || viewedRef.current === productId) return
    viewedRef.current = productId
    send("view", source)
  }

  // "click" es solo ir a la tienda ("Comprar en tienda"). Abrir una tarjeta ya cuenta como vista
  // desde el QuickView o la página de detalle.
  const trackStoreClick = (source?: SourceOverride) => send("click", source)
  const trackFavorite = (source?: SourceOverride) => send("favorite", source)
  const trackUnfavorite = (source?: SourceOverride) => send("unfavorite", source)

  return {
    trackView,
    trackFavorite,
    trackUnfavorite,
    trackStoreClick,
  }
}
