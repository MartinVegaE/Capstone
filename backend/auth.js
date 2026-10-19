// Autenticación (JWT en cookie httpOnly) y autorización por rol.
const express = require("express");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
const { rateLimit } = require("express-rate-limit");
const prisma = require("./db");
const config = require("./config");

const COOKIE_SESION = "fs_session";

const ROLES = ["ADMIN", "WAREHOUSE", "DRIVER", "SUPERVISOR"];

// Roles que pueden modificar datos (POST/PUT/PATCH/DELETE). El resto solo lee.
const ROLES_ESCRITURA = ["ADMIN", "WAREHOUSE"];

// Se compara contra este hash cuando el email no existe, para que el tiempo de
// respuesta no revele qué correos están registrados.
const HASH_FICTICIO = bcrypt.hashSync("usuario-inexistente", 10);

function opcionesCookie() {
  return {
    httpOnly: true,
    secure: config.cookieSecure,
    sameSite: "strict",
    path: "/",
  };
}

async function contrasenaValida(password, hash) {
  try {
    return await bcrypt.compare(password, hash);
  } catch {
    // Hash con formato inválido (p. ej. contraseñas antiguas en texto plano)
    return false;
  }
}

function usuarioPublico(user) {
  return { id: user.id, email: user.email, role: user.role };
}

// Firma el JWT y lo deja en la cookie de sesión
function iniciarSesion(res, user) {
  const token = jwt.sign(
    { sub: String(user.id), tv: user.tokenVersion },
    config.jwtSecret,
    { algorithm: "HS256", expiresIn: config.jwtExpiresIn }
  );
  const { exp } = jwt.decode(token);

  res.cookie(COOKIE_SESION, token, {
    ...opcionesCookie(),
    maxAge: exp * 1000 - Date.now(),
  });
}

function sesionInvalida(res, mensaje) {
  res.clearCookie(COOKIE_SESION, opcionesCookie());
  return res.status(401).json({ error: mensaje });
}

/**
 * Exige una sesión válida. Carga el usuario desde la BD en cada petición, así un
 * usuario desactivado o con la contraseña/rol cambiados pierde el acceso de inmediato.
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

    const user = await prisma.user.findUnique({
      where: { id: Number(payload.sub) },
    });
    if (!user || !user.isActive || user.tokenVersion !== payload.tv) {
      return sesionInvalida(res, "Tu sesión ya no es válida. Inicia sesión nuevamente.");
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

const limitadorLogin = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    error:
      "Demasiados intentos fallidos de inicio de sesión. Espera 15 minutos e intenta nuevamente.",
  },
});

const routerAuth = express.Router();

routerAuth.post("/login", limitadorLogin, async (req, res, next) => {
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
    const ok = await contrasenaValida(password, user?.passwordHash ?? HASH_FICTICIO);

    if (!user || !ok || !user.isActive) {
      return res.status(401).json({ error: "Credenciales inválidas." });
    }

    iniciarSesion(res, user);
    return res.json({ user: usuarioPublico(user) });
  } catch (e) {
    next(e);
  }
});

routerAuth.post("/logout", (_req, res) => {
  res.clearCookie(COOKIE_SESION, opcionesCookie());
  res.status(204).end();
});

routerAuth.get("/me", requerirSesion, (req, res) => {
  res.json({ user: usuarioPublico(req.user) });
});

module.exports = {
  ROLES,
  routerAuth,
  iniciarSesion,
  requerirSesion,
  requerirRol,
  soloLecturaSalvoEscritores,
};
