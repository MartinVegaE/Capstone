// Autenticación (JWT en cookie httpOnly) y autorización por rol.
const express = require("express");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
const { rateLimit } = require("express-rate-limit");
const prisma = require("./db");
const config = require("./config");
const { problemaConPassword } = require("./passwords");

const COOKIE_SESION = "fs_session";

const ROLES = ["ADMIN", "WAREHOUSE", "DRIVER", "SUPERVISOR"];

// Roles que pueden modificar datos (POST/PUT/PATCH/DELETE). El resto solo lee.
const ROLES_ESCRITURA = ["ADMIN", "WAREHOUSE"];

const INACTIVIDAD_SEG = config.sesionInactividadMin * 60;
const MAXIMA_SEG = config.sesionMaximaHoras * 3600;

// Se compara contra este hash cuando el email no existe o el hash guardado no es
// bcrypt, para que el tiempo de respuesta no revele qué cuentas existen.
const HASH_FICTICIO = bcrypt.hashSync("usuario-inexistente", 10);
const FORMATO_BCRYPT = /^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/;

const ahora = () => Math.floor(Date.now() / 1000);

function opcionesCookie() {
  // Sin maxAge: cookie de sesión, se borra al cerrar el navegador
  return {
    httpOnly: true,
    secure: config.cookieSecure,
    sameSite: "strict",
    path: "/",
  };
}

async function contrasenaValida(password, hash) {
  if (typeof password !== "string" || typeof hash !== "string" || !FORMATO_BCRYPT.test(hash)) {
    await bcrypt.compare(String(password), HASH_FICTICIO);
    return false;
  }
  return bcrypt.compare(password, hash);
}

function usuarioPublico(user) {
  return { id: user.id, email: user.email, role: user.role };
}

/**
 * Firma el JWT y lo deja en la cookie de sesión. La sesión vence tras
 * SESSION_IDLE_MINUTES sin uso y, en cualquier caso, SESSION_MAX_HOURS después
 * del login (`at`), que se conserva al renovar.
 */
function iniciarSesion(res, user, inicioSesion = ahora()) {
  const exp = Math.min(ahora() + INACTIVIDAD_SEG, inicioSesion + MAXIMA_SEG);
  const token = jwt.sign(
    { sub: String(user.id), tv: user.tokenVersion, at: inicioSesion, exp },
    config.jwtSecret,
    { algorithm: "HS256" }
  );
  res.cookie(COOKIE_SESION, token, opcionesCookie());
}

function sesionInvalida(res, mensaje) {
  res.clearCookie(COOKIE_SESION, opcionesCookie());
  return res.status(401).json({ error: mensaje });
}

/**
 * Exige una sesión válida. Carga el usuario desde la BD en cada petición, así un
 * usuario desactivado o con la contraseña/rol cambiados pierde el acceso de inmediato.
 * Renueva la cookie cuando pasó más de la mitad de la ventana de inactividad.
 */
async function requerirSesion(req, res, next) {
  try {
    const token = req.cookies?.[COOKIE_SESION];
    if (!token) {
      return res.status(401).json({ error: "Debes iniciar sesión." });
    }

    let payload;
    try {
      payload = jwt.verify(token, config.jwtSecret, { algorithms: ["HS256"] });
    } catch {
      return sesionInvalida(res, "Tu sesión expiró. Inicia sesión nuevamente.");
    }
    if (typeof payload.at !== "number" || typeof payload.tv !== "number") {
      return sesionInvalida(res, "Tu sesión expiró. Inicia sesión nuevamente.");
    }

    const user = await prisma.user.findUnique({
      where: { id: Number(payload.sub) },
    });
    if (!user || !user.isActive || user.tokenVersion !== payload.tv) {
      return sesionInvalida(res, "Tu sesión ya no es válida. Inicia sesión nuevamente.");
    }

    const restante = payload.exp - ahora();
    if (restante < INACTIVIDAD_SEG / 2 && ahora() < payload.at + MAXIMA_SEG) {
      iniciarSesion(res, user, payload.at);
    }

    req.user = user;
    next();
  } catch (e) {
    next(e);
  }
}

function requerirRol(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res
        .status(403)
        .json({ error: "No tienes permisos para realizar esta acción." });
    }
    next();
  };
}

// Lecturas para cualquier usuario autenticado; escrituras solo para ROLES_ESCRITURA.
function soloLecturaSalvoEscritores(req, res, next) {
  if (req.method === "GET" || req.method === "HEAD") return next();
  return requerirRol(...ROLES_ESCRITURA)(req, res, next);
}

const MENSAJE_LIMITE = {
  error:
    "Demasiados intentos fallidos. Espera 15 minutos e intenta nuevamente.",
};

// Por IP (requiere TRUST_PROXY correcto detrás de nginx)
const limitadorLoginIp = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: MENSAJE_LIMITE,
});

// Por cuenta: frena ataques a un mismo usuario desde muchas IPs
const limitadorLoginCuenta = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  standardHeaders: false,
  legacyHeaders: false,
  keyGenerator: (req) =>
    `cuenta:${String(req.body?.email ?? "").trim().toLowerCase()}`,
  message: MENSAJE_LIMITE,
});

const limitadorCambioPassword = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  skipSuccessfulRequests: true,
  standardHeaders: false,
  legacyHeaders: false,
  keyGenerator: (req) => `usuario:${req.user.id}`,
  message: MENSAJE_LIMITE,
});

const routerAuth = express.Router();

routerAuth.post("/login", limitadorLoginIp, limitadorLoginCuenta, async (req, res, next) => {
  try {
    const { email, password } = req.body || {};
    if (
      typeof email !== "string" ||
      typeof password !== "string" ||
      !email.trim() ||
      !password
    ) {
      return res
        .status(400)
        .json({ error: "Email y contraseña son obligatorios." });
    }

    const user = await prisma.user.findUnique({
      where: { email: email.trim().toLowerCase() },
    });
    const ok = await contrasenaValida(password, user?.passwordHash);

    if (!user || !ok || !user.isActive) {
      return res.status(401).json({ error: "Credenciales inválidas." });
    }

    iniciarSesion(res, user);
    return res.json({ user: usuarioPublico(user) });
  } catch (e) {
    next(e);
  }
});

// Cierra TODAS las sesiones del usuario (incrementa tokenVersion), así una copia
// del token tampoco sirve después del logout.
routerAuth.post("/logout", async (req, res, next) => {
  try {
    let payload = null;
    try {
      payload = jwt.verify(req.cookies?.[COOKIE_SESION] ?? "", config.jwtSecret, {
        algorithms: ["HS256"],
      });
    } catch {
      // Sin token o token inválido/vencido: no hay nada que revocar
    }
    if (payload && typeof payload.tv === "number") {
      await prisma.user.updateMany({
        where: { id: Number(payload.sub), tokenVersion: payload.tv },
        data: { tokenVersion: { increment: 1 } },
      });
    }
    res.clearCookie(COOKIE_SESION, opcionesCookie());
    res.status(204).end();
  } catch (e) {
    next(e);
  }
});

routerAuth.get("/me", requerirSesion, (req, res) => {
  res.json({ user: usuarioPublico(req.user) });
});

// Cambio de la propia contraseña: exige la actual. Cierra las demás sesiones.
routerAuth.post(
  "/cambiar-password",
  requerirSesion,
  limitadorCambioPassword,
  async (req, res, next) => {
    try {
      const { actual, nueva } = req.body || {};
      if (!(await contrasenaValida(actual, req.user.passwordHash))) {
        return res.status(400).json({ error: "La contraseña actual no es correcta." });
      }
      const problema = problemaConPassword(nueva, req.user.email);
      if (problema) {
        return res.status(400).json({ error: problema });
      }
      if (nueva === actual) {
        return res
          .status(400)
          .json({ error: "La nueva contraseña debe ser distinta de la actual." });
      }

      const user = await prisma.user.update({
        where: { id: req.user.id },
        data: {
          passwordHash: await bcrypt.hash(nueva, 10),
          tokenVersion: { increment: 1 },
        },
      });
      iniciarSesion(res, user);
      res.json({ user: usuarioPublico(user) });
    } catch (e) {
      next(e);
    }
  }
);

module.exports = {
  ROLES,
  routerAuth,
  requerirSesion,
  requerirRol,
  soloLecturaSalvoEscritores,
};
