// src/components/ui/DealBadge.tsx
import type { Discount } from "../../utils/discount"
import { describeDiscount } from "../../utils/discount"

type Props = {
  discount: Discount
  /** "card" → chips compactos sobre la imagen. "detail" → con borde y sombra, junto al precio. */
  variant?: "card" | "detail"
  className?: string
}

/** Porcentaje de descuento y, si la oferta empezó hace poco, la etiqueta "Nueva". */
export default function DealBadge({ discount, variant = "card", className = "" }: Props) {
  const size =
    variant === "detail"
      ? "border-2 border-black px-2 py-1 text-[10px] tracking-widest shadow-[2px_2px_0_0_#000] sm:text-xs"
      : "px-1.5 py-0.5 text-[10px] tracking-wide sm:text-xs"

  return (
    <span className={`inline-flex items-center gap-1 ${className}`}>
      <span title={describeDiscount(discount)} className={`whitespace-nowrap bg-yellow-400 font-black text-black ${size}`}>
        -{discount.percent}%
      </span>
      {discount.isNew && (
        <span title="Rebajado en los últimos 3 días" className={`whitespace-nowrap bg-black font-black uppercase text-yellow-400 ${size}`}>
          Nueva
        </span>
      )}
    </span>
  )
}
