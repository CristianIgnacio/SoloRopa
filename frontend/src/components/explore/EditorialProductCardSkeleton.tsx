// src/components/explore/EditorialProductCardSkeleton.tsx
// Placeholder de EditorialProductCard. Las líneas de texto usan las mismas clases tipográficas que la
// card real, así cada fila mide lo mismo y nada se mueve cuando llegan los productos.

export default function EditorialProductCardSkeleton() {
  return (
    <div className="flex flex-col" aria-hidden="true">
      <div className="aspect-[3/4] w-full skeleton-shimmer" />
      <p className="mt-2 text-[10px]">
        <span className="inline-block h-2 w-14 align-middle skeleton-shimmer" />
      </p>
      <p className="text-xs sm:text-sm">
        <span className="inline-block h-2.5 w-4/5 align-middle skeleton-shimmer" />
      </p>
      <p className="text-sm">
        <span className="inline-block h-2.5 w-12 align-middle skeleton-shimmer" />
      </p>
    </div>
  )
}
