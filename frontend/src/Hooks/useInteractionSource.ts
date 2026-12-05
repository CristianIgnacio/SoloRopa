// Origen de las interacciones (utils/interactionSources).
//
// - Las tarjetas y botones dentro de una <InteractionSourceSection> leen su origen con useInteractionSource().
// - El QuickView se dibuja fuera de las secciones, así que la sección anota en useOpenedFromStore dónde
//   fue el último click, y el QuickView lo toma al abrirse.
import { createContext, useContext } from "react"
import { create } from "zustand"
import type { InteractionSource } from "../utils/interactionSources"

export const InteractionSourceContext = createContext<InteractionSource | null>(null)

/** El origen de la sección que envuelve al componente; null si no está dentro de ninguna. */
export const useInteractionSource = () => useContext(InteractionSourceContext)

type OpenedFromState = {
  openedFrom: InteractionSource | null
  setOpenedFrom: (source: InteractionSource | null) => void
}

export const useOpenedFromStore = create<OpenedFromState>((set) => ({
  openedFrom: null,
  setOpenedFrom: (openedFrom) => set({ openedFrom }),
}))
