import axiosSecure from "../utils/axiosSecure";
import type { InteractionSource } from "../utils/interactionSources";

const API_URL = "/api/product-events";

export type ProductEventType = "view" | "click" | "favorite" | "unfavorite";

type ProductEventPayload = {
  productId: string;
  type: ProductEventType;
  source?: InteractionSource | null;  // dónde ocurrió (utils/interactionSources)
  visitorId?: string | null;          // id anónimo del navegador (utils/visitorId)
};

const createProductEvent = async (payload : ProductEventPayload) => {
  const res = await axiosSecure.post(`${API_URL}`, payload );
  return res.data;
}

export default createProductEvent
