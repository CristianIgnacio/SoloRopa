// Los eventos guardan un hash de la IP, no la IP: sirve para frenar abusos (muchos eventos desde
// la misma red) sin guardar un dato personal. Con la clave del servidor no se puede revertir
// probando las ~4 mil millones de IPs posibles, como pasaría con un SHA-256 simple.
import crypto from "node:crypto";
import config from "./config";

export function hashIp(ip: string): string {
  return crypto.createHmac("sha256", String(config.JWT_SECRET)).update(ip).digest("hex").slice(0, 32);
}
