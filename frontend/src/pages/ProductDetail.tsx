import { useState, useEffect } from "react"
import ProductImage from "../components/ui/ProductImage"
import { useParams, useNavigate, useLocation, useSearchParams } from "react-router-dom"
import type { Product } from "../Types/Types"
import productService from "../services/products"
import { useProductEvents } from "../Hooks/useProductEvents"
import FavoriteButton from "../components/ui/FavoriteButton"
import SaveButton from "../components/ui/SaveButton"
import HoverImageZoom from "../components/ui/HoverImageZoom"
import { useProductVariants } from "../Hooks/useProductVariants"
import VariantSelector from "../components/product/VariantSelector"
import ProductCardHover from "../components/product/ProductCardHover"
import ProductQuickView from "../components/product/ProductQuickView"
import ProductDetailSkeleton from "../components/product/ProductDetailSkeleton"
import ShareButton from "../components/ui/ShareButton"
import LowestPriceBadge from "../components/ui/LowestPriceBadge"
import PriceHistoryPanel from "../components/product/PriceHistoryPanel"
import { showsLowest30d } from "../utils/priceHistory"
import { describeDiscount, getDiscount } from "../utils/discount"
import DealBadge from "../components/ui/DealBadge"
import InteractionSourceSection from "../components/tracking/InteractionSourceSection"
import { InteractionSourceContext } from "../Hooks/useInteractionSource"
import { isInteractionSource, type InteractionSource } from "../utils/interactionSources"
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome"
import { faArrowUpRightFromSquare, faArrowLeft, faTag } from "@fortawesome/free-solid-svg-icons"


/** Aplana todos los canonicalTags en un array único */
const allCanonicalTags = (product: Product): string[] => {
  if (!product.canonicalTags) return []
  return Object.values(product.canonicalTags)
    .filter(Boolean)
    .flat() as string[]
}

/**
 * De dónde llegó la persona: el QuickView o la lista que la trajo (state de la navegación), el
 * ?src= de un link compartido o de un correo, o "directo" si no hay nada.
 */
const arrivalSource = (state: unknown, src: string | null): InteractionSource => {
  const fromState = (state as { source?: unknown } | null)?.source
  if (isInteractionSource(fromState)) return fromState
  if (isInteractionSource(src)) return src
  return "directo"
}

export default function ProductDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const [searchParams] = useSearchParams()
  const source = arrivalSource(location.state, searchParams.get("src"))
  const [product, setProduct] = useState<Product | null>(null)
  const [related, setRelated] = useState<Product[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [activeImage, setActiveImage] = useState(0)
  const [quickViewProduct, setQuickViewProduct] = useState<Product | null>(null)

  const { trackView, trackStoreClick } = useProductEvents(product?.id)

  const variantsState = useProductVariants(product)
  const { selectedVariant } = variantsState

  useEffect(() => {
    if (!id) return

    const fetchProduct = async () => {
      try {
        setLoading(true)
        setActiveImage(0)
        setRelated([])
        const data = await productService.getProductById(id)
        setProduct(data)

        // Cargar relacionados
        const rel = await productService.getRelatedProducts(id, 10)
        setRelated(rel)
      } catch (err: any) {
        setError(err.response?.data?.message || "Error al cargar el producto")
      } finally {
        setLoading(false)
      }
    }

    fetchProduct()
  }, [id])

  useEffect(() => {
    if (product?.id) {
      trackView(source)
    }
  }, [product?.id])

  if (loading) {
    return <ProductDetailSkeleton />
  }

  if (error || !product) {
    return (
      <div className="flex min-h-[50vh] flex-col items-center justify-center gap-4">
        <p className="text-xl font-medium text-slate-700">{error || "Producto no encontrado"}</p>
        <button
          onClick={() => navigate(-1)}
          className="rounded-full bg-slate-900 px-6 py-2 text-white hover:bg-slate-800"
        >
          Volver
        </button>
      </div>
    )
  }

  const images = product.images
  const displayedPrice = selectedVariant?.price ?? product.price
  // La oferta es del precio "desde": no se muestra junto a una talla más cara.
  const discount = getDiscount(product)
  const shownDiscount = discount && displayedPrice === discount.price ? discount : null
  const canonicalList = allCanonicalTags(product)
  const displayTags = [...new Set([...(product.tags ?? []), ...canonicalList])].slice(0, 16)

  return (
    <InteractionSourceContext.Provider value={source}>
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
      <button
        onClick={() => navigate(-1)}
        className="mb-8 flex items-center gap-2 text-sm font-medium text-slate-500 hover:text-slate-900"
      >
        <FontAwesomeIcon icon={faArrowLeft} />
        Volver
      </button>

      <div className="grid grid-cols-1 gap-12 lg:grid-cols-2">
        {/* GALERÍA */}
        <div className="flex flex-col gap-4">
          <div className="group relative aspect-[3/4] w-full overflow-hidden border-4 border-black bg-white shadow-[8px_8px_0_0_#000] cursor-zoom-in">
            {images && images.length > 0 ? (
              <HoverImageZoom
                src={images[activeImage]?.src || "/img/no-image.svg"}
                alt={images[activeImage]?.alt || product.title}
                className="h-full w-full"
                zoomScale={1.8}
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-slate-400">
                Sin imagen
              </div>
            )}
          </div>

          {images && images.length > 1 && (
            <div className="grid grid-cols-5 gap-3">
              {images.slice(0, 5).map((img: any, index: number) => (
                <button
                  key={index}
                  onClick={() => setActiveImage(index)}
                  className={`min-h-[50px] overflow-hidden border-2 transition-all ${
                    activeImage === index
                      ? "border-black shadow-[4px_4px_0_0_#000]"
                      : "border-transparent hover:border-black"
                  }`}
                >
                  <ProductImage
                    src={img.src}
                    alt={img.alt || `Thumbnail ${index + 1}`}
                    className="aspect-square w-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* INFO */}
        <div className="flex flex-col pt-4 lg:pt-8">
          {/* Marca + ID corto */}
          <div className="mb-4 flex items-center justify-between">
            <span className="border-2 border-black bg-black px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-white shadow-[2px_2px_0_0_#000]">
              {product.brand.name}
            </span>
            <div className="flex items-center gap-2">
              <ShareButton productId={product.id} />
              <SaveButton productId={product.id} />
              <FavoriteButton productId={product.id} />
            </div>
          </div>

          <h1 className="mb-2 mt-2 text-4xl font-black uppercase tracking-tighter text-black sm:text-5xl border-b-4 border-black pb-4">
            {product.title}
          </h1>

          {/* Categoría + Género */}
          {(product.category || product.gender) && (
            <div className="mt-3 flex flex-wrap gap-2">
              {product.category && (
                <span className="border-2 border-black px-3 py-1 text-xs font-black uppercase tracking-widest text-black">
                  {product.category}
                </span>
              )}
              {product.gender && (
                <span className="border-2 border-yellow-400 bg-yellow-400 px-3 py-1 text-xs font-black uppercase tracking-widest text-black">
                  {product.gender}
                </span>
              )}
            </div>
          )}

          <div className="mb-8 mt-4 flex flex-wrap items-end gap-3">
            <p className="text-3xl font-bold text-slate-900">
              ${displayedPrice?.toLocaleString("es-CL")}
            </p>
            {shownDiscount && (
              <>
                <p className="mb-1 text-lg text-slate-500 line-through">
                  ${shownDiscount.originalPrice.toLocaleString("es-CL")}
                </p>
                <DealBadge discount={shownDiscount} variant="detail" className="mb-1" />
              </>
            )}
            {showsLowest30d(product.priceStats, displayedPrice) && (
              <LowestPriceBadge variant="detail" className="mb-1" />
            )}
            {shownDiscount && (
              <p className="w-full text-xs font-semibold text-slate-500">{describeDiscount(shownDiscount)}.</p>
            )}
          </div>

          {/* Seleccionador de Opciones Dinámico */}
          {product.variants && product.variants.length > 0 && (
            <div className="mb-8">
              <VariantSelector product={product} variantsState={variantsState} />
            </div>
          )}

          {/* Tags */}
          {displayTags.length > 0 && (
            <div className="mb-8">
              <p className="mb-2 text-[10px] font-black uppercase tracking-widest text-slate-400">
                <FontAwesomeIcon icon={faTag} className="mr-1.5" />
                Identificadores
              </p>
              <div className="flex flex-wrap gap-2">
                {displayTags.map(tag => (
                  <span
                    key={tag}
                    className="border border-slate-200 bg-slate-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-500 shadow-[1px_1px_0_0_#e2e8f0]"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </div>
          )}

          <PriceHistoryPanel productId={product.id} displayedPrice={displayedPrice} />

          <button
            onClick={() => {
              trackStoreClick(source)
              window.open(product.url, "_blank", "noopener,noreferrer")
            }}
            className="flex w-full items-center justify-center gap-2 border-4 border-black bg-black px-8 py-4 text-lg font-black uppercase tracking-widest text-white shadow-[4px_4px_0_0_#000] transition-all hover:-translate-y-1 hover:bg-yellow-400 hover:text-black hover:shadow-[8px_8px_0_0_#000] active:translate-y-0 active:shadow-none"
          >
            Comprar en {product.brand.name}
            <FontAwesomeIcon icon={faArrowUpRightFromSquare} className="text-sm" />
          </button>
          
          <p className="mt-4 text-center text-xs text-slate-500">
            Serás redirigido a la tienda oficial de la marca para completar tu compra de forma segura.
          </p>
        </div>
      </div>

      {/* PRODUCTOS RELACIONADOS */}
      {related.length > 0 && (
        <section className="mt-20 border-t-4 border-black pt-10">
          <div className="mb-6 flex items-center justify-between">
            <h2 className="text-2xl font-black uppercase tracking-tighter text-black">
              Te puede interesar
            </h2>
            <span className="text-xs font-bold uppercase tracking-widest text-slate-400">
              {product.category && `más ${product.category}`}
            </span>
          </div>

          {/* Barra horizontal scrolleable en móvil, grid en desktop */}
          <InteractionSourceSection source="relacionados">
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
              {related.map(rel => (
                <ProductCardHover
                  key={rel.id}
                  product={rel}
                  onClick={() => setQuickViewProduct(rel)}
                />
              ))}
            </div>
          </InteractionSourceSection>
        </section>
      )}

      <ProductQuickView
        product={quickViewProduct}
        open={!!quickViewProduct}
        onClose={() => setQuickViewProduct(null)}
      />
    </main>
    </InteractionSourceContext.Provider>
  )
}
