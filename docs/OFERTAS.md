# Ofertas reales

Un producto sale "en oferta" solo si el descuento es real. No basta con que la tienda
muestre un precio "antes" tachado: muchas lo dejan fijo todo el año o suben el precio
justo antes de "rebajarlo".

El resultado se guarda en `Product.deal` y lo usan el filtro `onSale`, la sección
**Últimas ofertas** de la portada, el orden por oferta en `/search` y las etiquetas de
descuento de las cards y del detalle.

## Cómo se decide

Siempre se mira el precio "desde" del producto (el más bajo entre variantes, igual que el
historial de precios).

1. **Con 30 días o más de historial antes de la rebaja, manda el historial.** El precio
   tiene que haber bajado respecto al **más bajo de los 30 días anteriores a la rebaja**.
   Es la misma regla que usa la Unión Europea contra los descuentos inflados. Si bajó en
   varios pasos seguidos, se compara con el precio que había antes del primero. El "antes"
   que declara la tienda se ignora: si el precio no bajó, no hay oferta.
2. **Con menos historial se acepta el "antes" de la tienda** (`comparePrice`). Estas ofertas
   quedan con `source: "store"` y en el detalle dicen "precio anterior que informa la tienda".
3. **En los dos casos:**

| Regla | Valor |
|---|---|
| Descuento | Entre **10% y 90%** (más de 90% suele ser un error de scraping) |
| Precio | $1.000 o más |
| Producto | Activo y con stock |
| Duración | Menos de **60 días**. Una rebaja más larga ya es el precio normal |

Los valores están en `backend/src/utils/deals.ts`.

## Qué se guarda

| Campo | Qué es |
|---|---|
| `price` | Precio "desde" rebajado |
| `referencePrice` | Precio con que se compara |
| `percent` | Descuento entero |
| `source` | `history` (comprobado con nuestro historial) o `store` (según la tienda) |
| `startedAt` | Cuándo empezó o bajó por última vez. `null` si ya estaba rebajado cuando empezamos a seguirlo |
| `activeSince` | Desde cuándo dura (para que venza a los 60 días) |

`startedAt` ordena las **Últimas ofertas**. Las que empezaron hace menos de 72 horas llevan
la etiqueta **Nueva** (`frontend/src/utils/discount.ts`). Las de `startedAt: null` quedan al
final.

Para saber cuándo empezó una oferta de la tienda, el historial guarda una fila también
cuando cambia solo el `comparePrice`. El gráfico y `priceStats` juntan esas filas con la
anterior, porque el precio no cambió.

## Cuándo se recalcula

- Al terminar el scrape de cada marca (`scrapeStore` en `backend/src/scrapers/index.ts`).
- En el cron diario, para todo el catálogo (`npm run scrape:all`), porque las ofertas
  también vencen con el paso del tiempo.
- A mano, sin scrapear: `npm run deals:refresh` (en `backend/`). Sirve para llenar el campo
  la primera vez o después de cambiar las reglas.

Un producto sin `deal` (nunca calculado) no sale en oferta. Después de desplegar esto hay que
correr `npm run deals:refresh` una vez o esperar al cron.

## API

- `GET /api/products?onSale=true`: solo ofertas reales.
- `sort=dealStartedAt&order=desc`: las más recientes primero.
- `sort=dealPercent&order=desc`: mayor descuento primero.

## Al principio

El historial de precios empezó a fines de noviembre de 2026, así que durante el primer mes
casi todas las ofertas son `source: "store"`. A medida que pasan los días se van comprobando
con el historial, y las "ofertas eternas" desaparecen solas cuando cumplen 30 días sin bajar.
