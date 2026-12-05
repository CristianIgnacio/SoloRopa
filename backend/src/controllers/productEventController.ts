import Product from "../models/Product";
import { Response, Request, NextFunction } from "express";
import ProductEventModel from "../models/ProductEvent";
import WishlistModel from "../models/Wishlist";
import { isInteractionSource } from "../constants/interactionSources";
import { hashIp } from "../utils/ipHash";

// Id anónimo del navegador (frontend/src/utils/visitorId): un UUID. Cualquier otra cosa se ignora.
const VISITOR_ID_PATTERN = /^[A-Za-z0-9-]{8,64}$/

// Sin sesión, cuántas personas distintas (visitorId) pueden sumar a los totales desde una misma red,
// por producto y tipo, en 24 h. Alcanza para una sala o una oficina; frena a quien invente visitorIds.
const MAX_VISITORS_PER_IP = 10

// Registrar una interacción con un producto (vista, click a la tienda, favorito)
const createProductEvent = async (req : Request, res : Response, next : NextFunction) => {
  try {
    const { productId, type } = req.body
    const userId = req.userId || null
    const ip = hashIp(req.ip || "unknown")
    const visitorId = typeof req.body.visitorId === "string" && VISITOR_ID_PATTERN.test(req.body.visitorId)
        ? req.body.visitorId
        : null
    // Un origen desconocido no invalida el evento: se guarda sin origen.
    const source = isInteractionSource(req.body.source) ? req.body.source : null

    if (!productId || !type) {
        return res.status(400).json({ message: "Missing data" })
    }

    if (!["view", "favorite", "unfavorite", "click"].includes(type)) {
        return res.status(400).json({ message: "Invalid event type" })
    }

    // Favoritos solo con sesión: sin esto cualquiera podría inflar favoritesCount mandando eventos sueltos.
    if (["favorite", "unfavorite"].includes(type) && !userId) {
        return res.status(401).json({ message: "Necesitas iniciar sesión para guardar favoritos" })
    }

    // --- Lógica Anti-Spam / Sincronización ---
    // Solo para vistas y clicks (acciones repetitivas). 
    // Favoritos no se saltan para mantener sincronía con el estado actual.
    let skipUpdate = false
    const last24h = new Date(Date.now() - 24 * 60 * 60 * 1000)

    if (["view", "click"].includes(type)) {
        // Quién es la persona: su cuenta y/o su navegador. La IP solo si no hay nada más,
        // porque muchas personas comparten red (universidad, datos móviles).
        const userCriteria: any[] = []
        if (userId) userCriteria.push({ userId })
        if (visitorId) userCriteria.push({ visitorId })
        if (!userCriteria.length) userCriteria.push({ ip })

        const existingEvent = await ProductEventModel.findOne({
            productId,
            type,
            $or: userCriteria,
            createdAt: { $gte: last24h }
        })

        if (existingEvent) {
            skipUpdate = true
            // Si el evento existente no tenía userId y ahora sí, lo actualizamos (sync guest -> user)
            if (!existingEvent.userId && userId) {
                await ProductEventModel.updateOne({ _id: existingEvent._id }, { $set: { userId } })
            }
        } else if (!userId) {
            // Personas distintas, no eventos: los repetidos de una misma persona también se registran.
            const visitorsFromIp = await ProductEventModel.distinct("visitorId", {
                productId,
                type,
                ip,
                createdAt: { $gte: last24h }
            })
            if (visitorsFromIp.length >= MAX_VISITORS_PER_IP) skipUpdate = true
        }
    } else {
        // Para favoritos, evitamos sumar/restar múltiples veces seguidas de forma descontrolada
        // Verificamos si el último evento de este usuario fue del mismo tipo
        const lastEvent = await ProductEventModel.findOne({
            productId,
            userId,
            type: { $in: ["favorite", "unfavorite"] }
        }).sort({ createdAt: -1 });

        // Si el último evento fue exactamente el mismo (ej: favorite y vuelve a mandar favorite),
        // ignoramos la actualización para no duplicar el contador.
        if (lastEvent && lastEvent.type === type) {
            skipUpdate = true;
        }
    }


    // Crear el evento siempre para analíticas brutas
    await ProductEventModel.create({
        productId,
        userId,
        type,
        ip,
        visitorId,
        source
    })

    if (skipUpdate) {
        return res.status(201).json({ ok: true, message: "Repeated event, log saved but score ignored" })
    }

    // --- Actualizar los totales del Producto ---
    // trendingScore no se toca aquí: lo recalcula services/trending una vez al día.
    const update: any = {}

    if (type === "view") {
        update.$inc = {
            viewsCount: 1,
        }

        // LÓGICA DE HISTORIAL/VISTOS RECIENTEMENTE
        if (userId && !skipUpdate) {
            // Se hace async flotante para no bloquear la respuesta HTTP
            (async () => {
                try {
                    let recentsList = await WishlistModel.findOne({ userId, name: "Vistos Recientemente" });
                    
                    if (!recentsList) {
                        recentsList = await WishlistModel.create({
                            userId,
                            name: "Vistos Recientemente",
                            isDefault: false,
                            isSystem: true,
                            visibility: "private",
                            items: []
                        });
                    }

                    // Remover si ya existía para actualizar posicionamiento
                    const itemIndex = recentsList.items.findIndex(
                        (item) => item.productId.toString() === productId
                    );

                    if (itemIndex !== -1) {
                        recentsList.items.splice(itemIndex, 1);
                    }

                    // Agregar al principio
                    recentsList.items.unshift({
                        productId,
                        addedAt: new Date()
                    } as any);

                    // Limitar a los últimos 30 elementos
                    if (recentsList.items.length > 30) {
                        recentsList.items = recentsList.items.slice(0, 30);
                    }

                    await recentsList.save();
                } catch (error) {
                    console.error("Error guardando Vistos Recientemente: ", error);
                }
            })();
        }
    }

    if (type === "click") {
        update.$inc = {
            clicksCount: 1,
        }
    }

    if (type === "favorite") {
        update.$inc = {
            favoritesCount: 1,
        }
    }

    if (type === "unfavorite") {
        update.$inc = {
            favoritesCount: -1,
        }
    }

    await Product.updateOne({ _id: productId }, update)

    return res.status(201).json({ ok: true })

    } catch (err){
        next(err);
    }
}

export {
    createProductEvent,
}