// src/components/product/ProductQuickView.tsx
import { useState, useEffect } from "react"
import ProductImage from "../ui/ProductImage"
import { useNavigate } from "react-router-dom"
import Modal from "../ui/Modal"
import FavoriteButton from "../ui/FavoriteButton"
import SaveButton from "../ui/SaveButton"
import HoverImageZoom from "../ui/HoverImageZoom"
import ShareButton from "../ui/ShareButton"
import { useProductVariants } from "../../Hooks/useProductVariants"
import VariantSelector from "./VariantSelector"
import type { Product } from "../../Types/Types"
import { useProductEvents } from "../../Hooks/useProductEvents"
import { InteractionSourceContext, useInteractionSource, useOpenedFromStore } from "../../Hooks/useInteractionSource"
import type { InteractionSource } from "../../utils/interactionSources"
import { showsLowest30d } from "../../utils/priceHistory"
import { getDiscount } from "../../utils/discount"
import DealBadge from "../ui/DealBadge"
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome"
import { faXmark, faArrowTrendDown, faArrowUpRightFromSquare, faTag } from "@fortawesome/free-solid-svg-icons"

type Props = {
  product: Product | null
  open: boolean
  onClose: () => void
}


/** Combina todos los tags canónicos en una lista plana */
const allCanonicalTags = (product: Product): string[] => {
  if (!product.canonicalTags) return []
  return Object.values(product.canonicalTags)
    .filter(Boolean)
    .flat() as string[]
}

export default function ProductQuickView({ product, open, onClose }: Props) {
    const [activeImage, setActiveImage] = useState(0)
    const navigate = useNavigate()

    const { trackView, trackStoreClick } = useProductEvents(product?.id)
    // De dónde se abrió: la sección donde se hizo click. Lo heredan los botones de adentro
    // (favorito, guardar) y la página de detalle si se sigue a "Ver en detalle".
    // Se fija una vez por apertura, durante el render (estado derivado de props, como recomienda React).
    const sectionSource = useInteractionSource()
    const openKey = open && product?.id ? product.id : null
    const [opened, setOpened] = useState<{ key: string | null; source: InteractionSource | null }>({ key: null, source: null })
    if (opened.key !== openKey) {
        setOpened({ key: openKey, source: openKey ? useOpenedFromStore.getState().openedFrom ?? sectionSource : null })
    }
    const source = opened.source

    const variantsState = useProductVariants(product, open)
    const { selectedVariant, resetVariants } = variantsState

    useEffect(() => {
        if (!opened.key) return
        // Ya se usó: un QuickView abierto después sin click en una sección no debe heredarlo.
        useOpenedFromStore.getState().setOpenedFrom(null)
        trackView(opened.source)
    }, [opened])

    const resetState = () => {
        setActiveImage(0)
        resetVariants()
    }

    const handleClose = () => {
        resetState()
        onClose()
    }

    if (!product) return null

    // La oferta es del precio "desde": no se muestra junto a una talla más cara.
    const discount = getDiscount(product)
    const shownDiscount = discount && (selectedVariant?.price ?? product.price) === discount.price ? discount : null

    const images = product.images
    const canonicalList = allCanonicalTags(product)
    // Combina tags nativos del scraper + canónicos, sin duplicados
    const displayTags = [...new Set([...(product.tags ?? []), ...canonicalList])].slice(0, 12)

    return (
        <Modal open={open} onClose={handleClose}>
        <InteractionSourceContext.Provider value={source}>
        {/* Botón cerrar */}
        <button
            onClick={handleClose}
            className="absolute right-3 top-3 z-50 flex h-8 w-8 items-center justify-center border-2 border-black bg-white text-black transition-colors hover:bg-black hover:text-white"
        >
            <FontAwesomeIcon icon={faXmark} />
        </button>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            {/* GALERÍA */}
            <div>
            {/* Imagen principal */}
            <div className="aspect-3/4 overflow-hidden border-2 border-black bg-white cursor-zoom-in group relative">
                <HoverImageZoom
                    src={images[activeImage]?.src || "/img/no-image.svg"}
                    alt={images[activeImage]?.alt || product.title}
                    className="h-full w-full"
                    zoomScale={1.8}
                />
            </div>

            {/* Thumbnails */}
            {images.length > 1 && (
                <div className="mt-3 grid grid-cols-5 gap-2">
                {images.slice(0, 5).map((img, index) => (
                    <button
                    key={index}
                    onClick={() => setActiveImage(index)}
                    className={`min-h-[50px] overflow-hidden border-2 transition-all ${
                        activeImage === index
                        ? "border-black shadow-[2px_2px_0_0_#000]"
                        : "border-transparent hover:border-black"
                    }`}
                    >
                    <ProductImage
                        src={img.src}
                        alt={img.alt || ""}
                        className="aspect-square w-full object-cover"
                    />
                    </button>
                ))}
                </div>
            )}
            </div>

            {/* INFO */}
            <div className="flex flex-col gap-3">
                <p className="w-fit border border-black bg-black px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest text-white shadow-[2px_2px_0_0_#000]">
                    {product.brand.name}
                </p>

                <h2 className="mt-1 text-2xl font-black uppercase tracking-tighter text-black">
                    {product.title}
                </h2>

                {/* Categoría + Género */}
                {(product.category || product.gender) && (
                    <div className="flex flex-wrap gap-2">
                        {product.category && (
                            <span className="border border-black px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest text-black">
                                {product.category}
                            </span>
                        )}
                        {product.gender && (
                            <span className="border border-yellow-400 bg-yellow-400 px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest text-black">
                                {product.gender}
                            </span>
                        )}
                    </div>
                )}

                <div className="flex items-center justify-between">
                    {/* <p className="text-xl font-bold">
                    ${product.price?.toLocaleString("es-CL")}
                    </p> */}

                    <p className="text-xl font-bold">
                        ${(selectedVariant?.price ?? product.price)?.toLocaleString("es-CL")}
                    </p>

                    {shownDiscount && (
                        <p className="flex items-center gap-2 text-sm text-slate-500">
                            <span className="line-through">${shownDiscount.originalPrice.toLocaleString("es-CL")}</span>
                            <DealBadge discount={shownDiscount} />
                        </p>
                    )}

                    <div className="flex items-center gap-2">
                        <ShareButton productId={product.id} />
                        <SaveButton productId={product.id} />
                        <FavoriteButton productId={product.id} />
                    </div>
                </div>

                {/* Opciones Dinámicas */}
                <div className="mt-2">
                    {product.variants?.length > 0 && (
                        <VariantSelector product={product} variantsState={variantsState} />
                    )}
                </div>

                {/* Tags */}
                {displayTags.length > 0 && (
                    <div className="mt-1">
                        <p className="mb-1.5 text-[9px] font-black uppercase tracking-widest text-slate-400">
                            <FontAwesomeIcon icon={faTag} className="mr-1" />
                            Tags
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                            {displayTags.map(tag => (
                                <span
                                    key={tag}
                                    className="border border-slate-200 bg-slate-50 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-slate-500"
                                >
                                    {tag}
                                </span>
                            ))}
                        </div>
                    </div>
                )}

            {showsLowest30d(product.priceStats, selectedVariant?.price ?? product.price) && (
                <p className="mb-2 text-sm font-bold text-green-700">
                    <FontAwesomeIcon icon={faArrowTrendDown} className="mr-1" />
                    Precio más bajo en 30 días
                </p>
            )}

            <div className="mt-2 flex flex-col gap-3 sm:flex-row">
                <button
                    onClick={() => {
                        handleClose()
                        navigate(`/producto/${product.id}`, { state: { source } })
                    }}
                    className="flex-1 border-2 border-black bg-white px-4 py-2.5 text-sm font-bold uppercase tracking-widest text-black shadow-[2px_2px_0_0_#000] transition-all hover:-translate-y-1 hover:bg-black hover:text-white hover:shadow-[4px_4px_0_0_#000] active:translate-y-0 active:shadow-none"
                >
                    Ver en detalle
                </button>

                <button
                    onClick={() => {
                        trackStoreClick(source)
                        handleClose()
                        window.open(product.url, "_blank", "noopener,noreferrer")
                    }}
                    className="flex-1 border-2 border-black bg-black px-4 py-2.5 text-sm font-bold uppercase tracking-widest text-white shadow-[2px_2px_0_0_#000] transition-all hover:-translate-y-1 hover:bg-yellow-400 hover:text-black hover:shadow-[4px_4px_0_0_#000] active:translate-y-0 active:shadow-none"
                >
                    Comprar en tienda
                    <FontAwesomeIcon icon={faArrowUpRightFromSquare} className="ml-1.5 text-xs opacity-70" />
                </button>
            </div>
            </div>
        </div>
        </InteractionSourceContext.Provider>
        </Modal>
    )
}
