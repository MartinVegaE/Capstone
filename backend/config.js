// Configuración de la API desde variables de entorno (ver .env.example).
// Falla al arrancar si algo falta o es inválido, en vez de fallar en la primera petición.
require("dotenv").config({ quiet: true });

const esProduccion = process.env.NODE_ENV === "production";

function error(mensaje) {
  throw new Error(`Configuración inválida: ${mensaje}`);
}

function parseBool(nombre, valor, porDefecto) {
  if (valor === undefined || valor === "") return porDefecto;
  if (/^(true|1|yes|si|sí)$/i.test(valor)) return true;
  if (/^(false|0|no)$/i.test(valor)) return false;
  return error(`${nombre} debe ser true o false (recibido "${valor}").`);
}

function parseEntero(nombre, valor, porDefecto, min, max) {
  if (valor === undefined || valor === "") return porDefecto;
  if (!/^\d+$/.test(valor.trim())) {
    return error(`${nombre} debe ser un número entero (recibido "${valor}").`);
  }
  const n = Number(valor);
  if (n < min || n > max) {
    return error(`${nombre} debe estar entre ${min} y ${max} (recibido ${n}).`);
  }
  return n;
}

// TRUST_PROXY: cantidad de proxies delante de la API (p. ej. 1 con nginx) o
// sus IPs/subredes separadas por coma (p. ej. "loopback, 172.18.0.0/16").
// No se acepta "true": haría confiar en cualquier X-Forwarded-For y permitiría
// saltarse el límite de intentos de login.
function parseTrustProxy(valor) {
  if (valor === undefined || valor.trim() === "") return undefined;
  const v = valor.trim();
  if (/^\d+$/.test(v)) return Number(v);
  if (/^(true|false)$/i.test(v)) {
    return error(
      'TRUST_PROXY no acepta true/false: usa la cantidad de proxies (p. ej. 1) o sus IPs/subredes (p. ej. "loopback, 172.18.0.0/16"); 0 si no hay proxy.'
    );
  }
  return v.split(",").map((s) => s.trim()).filter(Boolean);
}

const jwtSecret = process.env.JWT_SECRET || "";
if (jwtSecret.length < 32) {
  error(
    "JWT_SECRET debe tener al menos 32 caracteres. Genera uno con: " +
      "node -e \"console.log(require('crypto').randomBytes(48).toString('base64url'))\""
  );
}

const trustProxy = parseTrustProxy(process.env.TRUST_PROXY);
if (esProduccion && trustProxy === undefined) {
  error(
    "En producción define TRUST_PROXY (p. ej. 1 detrás de nginx, o 0 si la API recibe las conexiones directamente)."
  );
}

// En producción la cookie de sesión solo viaja por HTTPS, salvo que se desactive explícitamente
const cookieSecure = parseBool("COOKIE_SECURE", process.env.COOKIE_SECURE, esProduccion);
if (esProduccion && !cookieSecure) {
  console.warn(
    "⚠️  COOKIE_SECURE=false en producción: la cookie de sesión viajará también sin HTTPS."
  );
}

module.exports = {
  esProduccion,
  port: parseEntero("PORT", process.env.PORT, 4000, 1, 65535),
  jwtSecret,
  // La sesión expira tras este tiempo sin peticiones (se renueva con el uso)
  sesionInactividadMin: parseEntero(
    "SESSION_IDLE_MINUTES",
    process.env.SESSION_IDLE_MINUTES,
    30,
    5,
    240
  ),
  // Duración máxima de una sesión aunque haya actividad: luego hay que volver a entrar
  sesionMaximaHoras: parseEntero(
    "SESSION_MAX_HOURS",
    process.env.SESSION_MAX_HOURS,
    10,
    1,
    24
  ),
  cookieSecure,
  // Solo hace falta si el frontend se sirve desde otro origen (sin proxy)
  corsOrigins: (process.env.CORS_ORIGIN || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean),
  trustProxy: trustProxy ?? false,
};
