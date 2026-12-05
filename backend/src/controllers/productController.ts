import Product from "../models/Product";
import { Response, Request, NextFunction } from "express";
import { getPriceRows } from "../services/priceHistory";
import { computePriceStats, getPriceWindow, parseHistoryDays } from "../utils/priceTracking";
import { pickWithBrandCap } from "../utils/trending";
import { initialLoadEnd, NEW_ARRIVALS_MIN_CATEGORY_CONFIDENCE, selectNewArrivals } from "../utils/newArrivals";

const SIZE_ALIASES: Record<string, string[]> = {
  XXL: ['XXL', '2XL'],
  '3XL': ['3XL', 'XXXL'],
  '4XL': ['4XL', 'XXXXL'],
  'ÚNICA': ['ÚNICA', 'UNICA', 'OS', 'OSFA', 'ALL', 'STD', 'TU']
}

const escapeRegex = (value: string) => value.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')

// Productos que se muestran en los listados: activos y con al menos una imagen.
// Los retirados o sin imagen siguen accesibles por ID y desde favoritos.
const LISTABLE_FILTER = {
  isActive: { $ne: false },
  // Ojo: $nin con null sobre una ruta de array ("images.0.src") descarta todo.
  'images.0.src': { $type: 'string', $gt: '' }
}

// PRNG determinístico (mulberry32): misma semilla → misma secuencia
const seededRandom = (seed: number) => () => {
  seed = (seed + 0x6D2B79F5) | 0
  let t = seed
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

// Baraja (Fisher-Yates) con semilla: la misma semilla da el mismo orden,
// así la paginación del orden aleatorio es estable entre páginas.
const seededShuffle = <T>(items: T[], seed: number): T[] => {
  const rand = seededRandom(seed)
  const result = [...items]
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}

// Obtener productos paginados
const getAllProducts = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1)
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20))
    const sort = (req.query.sort as string) || 'createdAt'
    const order = req.query.order === 'desc' ? -1 : 1

    const skip = (page - 1) * limit

    const allowedSortFields = ['createdAt', 'price', 'trendingScore', 'favoritesCount', 'title']
    // Órdenes de ofertas (Product.deal). Los productos sin oferta quedan al final en orden descendente.
    const dealSortFields: Record<string, string> = { dealStartedAt: 'deal.startedAt', dealPercent: 'deal.percent' }
    const sortField = dealSortFields[sort] ?? (allowedSortFields.includes(sort) ? sort : 'createdAt')

    const filter: any = { ...LISTABLE_FILTER }
    if (req.query.brand) {
      const brands = String(req.query.brand).split(',')
      filter.brand = brands.length > 1 ? { $in: brands } : brands[0]
    }

    if (req.query.category) {
      const cats = String(req.query.category).split(',')
      filter.category = cats.length > 1 ? { $in: cats } : cats[0]
    }

    if (req.query.gender) {
      const genders = String(req.query.gender).split(',')
      filter.gender = genders.length > 1 ? { $in: genders } : genders[0]
    }

    if (req.query.q) {
      const qRegex = new RegExp(String(req.query.q), "i")
      filter.$or = [
        { title: qRegex },
        { tags: qRegex },
        { category: qRegex }
      ]
    }

    const minPrice = Number(req.query.minPrice)
    const maxPrice = Number(req.query.maxPrice)
    if (req.query.minPrice !== undefined && Number.isFinite(minPrice) && minPrice >= 0) {
      filter.price = { ...filter.price, $gte: minPrice }
    }
    if (req.query.maxPrice !== undefined && Number.isFinite(maxPrice) && maxPrice >= 0) {
      filter.price = { ...filter.price, $lte: maxPrice }
    }

    if (req.query.size) {
      const sizeMatchers = String(req.query.size).split(',').map(size => size.trim()).filter(Boolean).slice(0, 20)
        .map(size => {
          const aliases = SIZE_ALIASES[size.toUpperCase()] || [size]
          return new RegExp('(^|[\\s/-])(?:' + aliases.map(escapeRegex).join('|') + ')(?=$|[\\s/-])', 'i')
        })
      if (sizeMatchers.length) {
        filter.variants = {
          $elemMatch: {
            inStock: true,
            $or: [
              { size: { $in: sizeMatchers } },
              { title: { $in: sizeMatchers } }
            ]
          }
        }
      }
    }

    // Solo ofertas reales (utils/deals): no basta con que la tienda declare un precio "antes".
    if (req.query.onSale === 'true') {
      filter['deal.percent'] = { $gt: 0 }
    }

    // Filtros sobre canonicalTags (fit, style, color)
    if (req.query.fit) {
      filter['canonicalTags.fit'] = { $in: String(req.query.fit).split(',') }
    }

    if (req.query.style) {
      filter['canonicalTags.style'] = { $in: String(req.query.style).split(',') }
    }

    if (req.query.color) {
      filter['canonicalTags.color'] = { $in: String(req.query.color).split(',') }
    }

    if (req.query.inStock === 'true') {
      filter.inStock = true
    }

    if (sort === 'random') {
      const parsedSeed = Number(req.query.seed)
      const seed = Number.isInteger(parsedSeed) ? parsedSeed : Math.floor(Math.random() * 2 ** 31)

      // Solo IDs (liviano) en orden fijo, luego se barajan con la semilla
      const ids = await Product.find(filter).sort({ _id: 1 }).select('_id').lean()
      const shuffled = seededShuffle(ids.map(doc => String(doc._id)), seed)
      const pageIds = shuffled.slice(skip, skip + limit)

      const docs = await Product.find({ _id: { $in: pageIds } }).populate('brand')
      const byId = new Map(docs.map(doc => [String(doc._id), doc]))
      const products = pageIds.map(id => byId.get(id)).filter(Boolean)

      const total = shuffled.length
      const pages = Math.ceil(total / limit)
      return res.status(200).json({ success: true, data: products, total, page, pages, hasMore: page < pages, seed })
    }

    const [products, total] = await Promise.all([
      Product.find(filter)
        .populate('brand')
        // _id desempata: sin él, la paginación puede repetir o saltarse productos con el mismo valor.
        // En tendencia, los que empatan (casi siempre en 0) se ordenan por favoritos de siempre.
        .sort(sortField === 'trendingScore'
          ? { trendingScore: order, favoritesCount: order, _id: order }
          : { [sortField]: order, _id: order })
        .skip(skip)
        .limit(limit),
      Product.countDocuments(filter)
    ])

    const pages = Math.ceil(total / limit)

    res.status(200).json({
      success: true,
      data: products,
      total,
      page,
      pages,
      hasMore: page < pages
    })
  } catch (err) {
    next(err)
  }
}

// Obtener un producto por ID
const getProductById = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const product = await Product.findById(req.params.id).populate('brand');

    if (!product) {
      return res.status(404).json({
        success: false,
        message: 'Producto no encontrado'
      });
    }

    res.status(200).json({
      success: true,
      data: product
    });

  } catch (err) {
    next(err);
  }
};

// Crear un nuevo producto
export const createProduct = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const product = await Product.create(req.body);
    const populatedProduct = await Product.findById(product._id).populate('brand');

    res.status(201).json({
      success: true,
      message: 'Producto creado exitosamente',
      data: populatedProduct
    });

  } catch (err) {
    next(err);
  }
};

// Tope por marca en "En tendencia", para que un drop grande de una marca no llene la sección.
const TRENDING_MAX_PER_BRAND = 3

// Productos en tendencia (interés de los últimos 14 días, ver utils/trending). Si en la ventana no hay
// suficientes, se completa con lo más guardado y visto de siempre, así la sección nunca queda corta.
const getTrendingProducts = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20))
    const filter = { ...LISTABLE_FILTER, inStock: true }
    const poolSize = limit * 4
    const toCandidates = (docs: { _id: unknown; brand: unknown }[]) =>
      docs.map(doc => ({ id: String(doc._id), brand: String(doc.brand) }))

    const trending = toCandidates(await Product.find({ ...filter, trendingScore: { $gt: 0 } }, { brand: 1 })
      .sort({ trendingScore: -1, _id: -1 })
      .limit(poolSize)
      .lean())
    let picked = pickWithBrandCap(trending, limit, TRENDING_MAX_PER_BRAND)

    if (picked.length < limit) {
      const popular = toCandidates(await Product.find({ ...filter, _id: { $nin: picked.map(p => p.id) } }, { brand: 1 })
        .sort({ favoritesCount: -1, clicksCount: -1, viewsCount: -1, createdAt: -1 })
        .limit(poolSize)
        .lean())
      picked = pickWithBrandCap(popular, limit, TRENDING_MAX_PER_BRAND, picked)
      // Con pocas marcas en stock el tope puede dejarla corta: ahí se completa sin tope.
      if (picked.length < limit) picked = pickWithBrandCap([...trending, ...popular], limit, Infinity, picked)
    }

    const docs = await Product.find({ _id: { $in: picked.map(p => p.id) } }).populate("brand")
    const byId = new Map(docs.map(doc => [String(doc._id), doc]))
    const products = picked.map(p => byId.get(p.id)).filter(Boolean)

    res.json({ success: true, data: products })

  } catch (err) {
    next(err)
  }
}

// Primer producto de cada marca = cuándo se empezó a scrapear. Cambia solo al sumar marcas, así que
// basta con recalcularlo cada hora.
const BRAND_FIRST_SEEN_TTL_MS = 60 * 60 * 1000
let brandFirstSeenCache: { at: number; byBrand: Map<string, Date> } | null = null

const getBrandFirstSeen = async (): Promise<Map<string, Date>> => {
  if (brandFirstSeenCache && Date.now() - brandFirstSeenCache.at < BRAND_FIRST_SEEN_TTL_MS) {
    return brandFirstSeenCache.byBrand
  }
  const rows = await Product.aggregate<{ _id: unknown; first: Date }>([
    { $group: { _id: "$brand", first: { $min: "$createdAt" } } },
  ])
  const byBrand = new Map(rows.filter(r => r.first).map(r => [String(r._id), r.first]))
  brandFirstSeenCache = { at: Date.now(), byBrand }
  return byBrand
}

// Nuevas llegadas (reglas en utils/newArrivals): prendas que aparecieron después de la carga inicial de
// su marca, con stock, precio y categoría reconocida; a lo más 3 por marca e intercaladas. Si no
// alcanzan, se completa con lo más nuevo que cumpla la calidad aunque sea de una carga inicial.
const getNewestProducts = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 15))
    const poolSize = limit * 20
    const quality = {
      ...LISTABLE_FILTER,
      inStock: true,
      price: { $gt: 0 },
      categoryConfidence: { $gte: NEW_ARRIVALS_MIN_CATEGORY_CONFIDENCE },
    }
    const toCandidates = (docs: { _id: unknown; brand: unknown; createdAt?: Date; trendingScore?: number }[]) =>
      docs.map(doc => ({
        id: String(doc._id),
        brand: String(doc.brand),
        createdAt: doc.createdAt ?? new Date(0),
        trendingScore: doc.trendingScore ?? 0,
      }))
    const fields = { brand: 1, createdAt: 1, trendingScore: 1 }

    const firstSeen = await getBrandFirstSeen()
    const afterInitialLoad = [...firstSeen].map(([brand, first]) => ({
      brand,
      createdAt: { $gt: initialLoadEnd(first) },
    }))

    const candidates = afterInitialLoad.length === 0 ? [] : toCandidates(
      await Product.find({ ...quality, $or: afterInitialLoad }, fields)
        .sort({ createdAt: -1 })
        .limit(poolSize)
        .lean()
    )

    let fallback: typeof candidates = []
    if (candidates.length < limit) {
      fallback = toCandidates(
        await Product.find({ ...quality, _id: { $nin: candidates.map(c => c.id) } }, fields)
          .sort({ createdAt: -1 })
          .limit(poolSize)
          .lean()
      )
    }

    const picked = selectNewArrivals(candidates, limit, fallback)
    const docs = await Product.find({ _id: { $in: picked.map(p => p.id) } }).populate("brand")
    const byId = new Map(docs.map(doc => [String(doc._id), doc]))
    const products = picked.map(p => byId.get(p.id)).filter(Boolean)

    res.json({ success: true, data: products })

  } catch (err) {
    next(err)
  }
}

// Obtener productos relacionados por categoría (misma marca primero)
const getRelatedProducts = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params
    const limit = Math.min(20, Number(req.query.limit) || 10)

    const product = await Product.findById(id)
    if (!product) return res.status(404).json({ success: false, message: 'Producto no encontrado' })

    // Misma marca misma categoría (excluye el propio)
    const sameBrandSameCategory = await Product.find({
      ...LISTABLE_FILTER,
      _id: { $ne: product._id },
      brand: product.brand,
      category: product.category
    }).limit(limit).populate('brand')

    // Completar con misma categoría de cualquier marca si faltan
    const remaining = limit - sameBrandSameCategory.length
    const sameCategoryIds = sameBrandSameCategory.map(p => p._id)
    const extraIds = [product._id, ...sameCategoryIds]

    const otherCategory = remaining > 0
      ? await Product.find({
          ...LISTABLE_FILTER,
          _id: { $nin: extraIds },
          category: product.category
        }).limit(remaining).populate('brand')
      : []

    const related = [...sameBrandSameCategory, ...otherCategory]

    res.json({ success: true, data: related })
  } catch (err) {
    next(err)
  }
}

// Historial de precios para el gráfico: GET /api/products/:id/price-history?days=90
const getPriceHistory = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const days = parseHistoryDays(req.query.days)
    const rows = await getPriceRows(String(req.params.id)) // id malformado → CastError → 400
    const now = new Date()

    // Los precios cambian una vez al día (cron), así que una hora de caché basta.
    res.set('Cache-Control', 'public, max-age=3600')
    res.json({
      success: true,
      data: {
        days,
        points: getPriceWindow(rows, now, days),
        stats: computePriceStats(rows, now),
      },
    })
  } catch (err) {
    next(err)
  }
}

export { getAllProducts, getProductById, getTrendingProducts, getNewestProducts, getRelatedProducts, getPriceHistory }
