// Id anónimo de este navegador, guardado en localStorage. Distingue a personas que comparten red
// (universidad, datos móviles), cosa que la IP no puede. No identifica a nadie: es un UUID al azar.
const STORAGE_KEY = "soloropa_visitor_id"

let cached: string | null = null

const randomId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`

/** El id de este navegador, o null si localStorage no está disponible (modo privado estricto). */
export function getVisitorId(): string | null {
  if (cached) return cached
  try {
    let id = localStorage.getItem(STORAGE_KEY)
    if (!id) {
      id = randomId()
      localStorage.setItem(STORAGE_KEY, id)
    }
    cached = id
    return id
  } catch {
    return null
  }
}
