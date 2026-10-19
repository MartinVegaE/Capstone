// Configuración de la API desde variables de entorno (ver .env.example).
// Falla al arrancar si falta algo obligatorio, en vez de fallar en la primera petición.
require("dotenv").config();

const esProduccion = process.env.NODE_ENV === "production";

const jwtSecret = process.env.JWT_SECRET || "";
if (jwtSecret.length < 32) {
  throw new Error(
    "JWT_SECRET debe tener al menos 32 caracteres. Genera uno con: " +
      "node -e \"console.log(require('crypto').randomBytes(48).toString('base64url'))\""
  );
}

// TRUST_PROXY: número de proxies delante de la API (p. ej. 1 con nginx), "true" o una lista de IPs
function parseTrustProxy(valor) {
  if (!valor) return false;
  if (/^\d+$/.test(valor)) return Number(valor);
  if (valor === "true") return true;
  return valor;
}

module.exports = {
  esProduccion,
  port: Number(process.env.PORT) || 4000,
  jwtSecret,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || "8h",
  // En producción la cookie de sesión solo viaja por HTTPS
  cookieSecure: process.env.COOKIE_SECURE
    ? process.env.COOKIE_SECURE === "true"
    : esProduccion,
  // Solo hace falta si el frontend se sirve desde otro origen (sin proxy)
  corsOrigins: (process.env.CORS_ORIGIN || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean),
  trustProxy: parseTrustProxy(process.env.TRUST_PROXY),
};
