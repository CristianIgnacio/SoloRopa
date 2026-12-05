// Marca de dónde vienen las interacciones de todo lo que envuelve (ver Hooks/useInteractionSource).
// No agrega caja al layout (display: contents), así que se puede poner alrededor de un grid o un carrusel.
import type { ReactNode } from "react"
import { InteractionSourceContext, useOpenedFromStore } from "../../Hooks/useInteractionSource"
import type { InteractionSource } from "../../utils/interactionSources"

type Props = {
  source: InteractionSource
  children: ReactNode
}

export default function InteractionSourceSection({ source, children }: Props) {
  const setOpenedFrom = useOpenedFromStore((s) => s.setOpenedFrom)
  // En fase de captura: se anota antes de que la tarjeta abra el QuickView.
  const remember = () => setOpenedFrom(source)

  return (
    <InteractionSourceContext.Provider value={source}>
      <div
        className="contents"
        onClickCapture={remember}
        onKeyDownCapture={(e) => {
          if (e.key === "Enter" || e.key === " ") remember()
        }}
      >
        {children}
      </div>
    </InteractionSourceContext.Provider>
  )
}
