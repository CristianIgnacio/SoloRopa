// src/components/product/ProductCardHover.tsx
import { useState } from "react"
import ProductImage from "../ui/ProductImage"
import FavoriteButton from "../ui/FavoriteButton"
import SaveButton from "../ui/SaveButton"
import type { Product } from "../../Types/Types"
import { useProductEvents } from "../../Hooks/useProductEvents"
import { showsLowest30d } from "../../utils/priceHistory"
import LowestPriceBadge from "../ui/LowestPriceBadge"
import DealBadge from "../ui/DealBadge"
import { getDiscount } from "../../utils/discount"

type Props = {
  product: Product
  onClick?: () => void
  /** "natural" → la card crece según el alto real de la imagen (masonry libre)
   *  "fixed"   → aspect-ratio 4/5 fijo (grid uniforme, default) */
  imageMode?: "natural" | "fixed"
  /** "default" → borde negro + sombra dura (estilo actual)
   *  "clean"   → sin borde, sombra ni redondeo (estilo editorial) */
  variant?: "default" | "clean"
}

export default function ProductCardHover({ product, onClick, imageMode = "fixed", variant = "default" }: Props) {
    const { trackClick } = useProductEvents(product.id)
    const [imageLoaded, setImageLoaded] = useState(false)

    const handleInternalClick = () => {
        trackClick()
        onClick?.()
    }

    const discount = getDiscount(product)
    // Con oferta se muestra el precio "desde" rebajado, que puede ser de otra talla que product.price.
    const displayedPrice = discount?.price ?? product.price
    const isLowest30d = showsLowest30d(product.priceStats, displayedPrice)

    const isNatural = imageMode === "natural"
    const isClean = variant === "clean"

    return (
        <div
            onClick={handleInternalClick}
            className={
                isClean
                    ? "group relative cursor-pointer overflow-hidden bg-white"
                    : "group relative cursor-pointer overflow-hidden rounded-sm border-2 border-black bg-white shadow-none transition-all hover:-translate-y-1 hover:shadow-[6px_6px_0_0_#000]"
            }
        >
      {/* ── Contenedor de imagen ──────────────────────────────────────────── */}
      {isNatural ? (
        /* Modo natural: sin aspect-ratio → la imagen dicta el alto */
        <div className="relative w-full overflow-hidden">
          {!imageLoaded && (
            /* Placeholder mientras carga: ocupa un espacio razonable */
            <div className="skeleton-shimmer w-full" style={{ paddingBottom: "125%" }} />
          )}
          <ProductImage
            src={product.images[0]?.src}
            alt={product.images[0]?.alt || ""}
            onLoad={() => setImageLoaded(true)}
            onError={() => setImageLoaded(true)}
            className={`w-full h-auto block object-cover transition-all duration-300 group-hover:scale-105 img-fade-in ${imageLoaded ? "loaded" : "absolute inset-0 h-full"}`}
            loading="lazy"
          />
        </div>
      ) : (
        /* Modo fijo: aspect-ratio 4/5 */
        <div className="relative aspect-[4/5] w-full overflow-hidden">
          {!imageLoaded && (
            <div className="skeleton-shimmer absolute inset-0 z-10" />
          )}
          <ProductImage
            src={product.images[0]?.src}
            alt={product.images[0]?.alt || ""}
            onLoad={() => setImageLoaded(true)}
            onError={() => setImageLoaded(true)}
            className={`h-full w-full object-cover transition-all duration-300 group-hover:scale-105 img-fade-in ${imageLoaded ? "loaded" : ""}`}
            loading="lazy"
          />
        </div>
      )}

      {/* Etiquetas de precio: se ocultan con el hover, donde el overlay ocupa la esquina */}
      {(discount || isLowest30d) && (
        <div className="pointer-events-none absolute left-2 top-2 z-10 flex flex-col items-start gap-1 transition-opacity duration-200 lg:group-hover:opacity-0">
          {discount && <DealBadge discount={discount} />}
          {isLowest30d && <LowestPriceBadge />}
        </div>
      )}

      {/* Overlay — solo aparece al hacer hover */}
      <div
        className={`
          absolute inset-0
          hidden lg:flex flex-col justify-between
          ${isClean ? "bg-[linear-gradient(to_bottom,rgba(0,0,0,0.45),transparent_22%,transparent_50%,rgba(0,0,0,0.75))]" : "bg-black/50"}
          p-3
          opacity-0
          transition-opacity duration-200
          group-hover:opacity-100
        `}
      >
        {/* Top: marcador izquierda, corazón derecha */}
        <div className="flex justify-between">
          <SaveButton productId={product.id} variant="card" />
          <FavoriteButton productId={product.id} />
        </div>

        {/* Bottom info */}
        <div className="text-white">
          <p className="text-[10px] font-bold uppercase tracking-widest text-yellow-400">{product.brand.name}</p>
          <p className="text-sm font-bold leading-tight">
            {product.title}
          </p>
          <p className="mt-1 flex items-baseline gap-2 text-sm font-extrabold">
            ${displayedPrice?.toLocaleString("es-CL")}
            {discount && (
              <span className="text-xs font-semibold text-white/70 line-through">
                ${discount.originalPrice.toLocaleString("es-CL")}
              </span>
            )}
          </p>
        </div>
      </div>
    </div>
  )
}
