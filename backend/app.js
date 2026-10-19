// Aplicación Express: middlewares, autenticación, permisos y rutas.
// index.js solo la levanta; los tests la importan sin abrir un puerto.
const config = require("./config");
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const cookieParser = require("cookie-parser");
const {
  routerAuth,
  requerirSesion,
  requerirRol,
  soloLecturaSalvoEscritores,
} = require("./auth");

const app = express();

app.set("trust proxy", config.trustProxy);
app.use(helmet());

// En producción frontend y API comparten origen (proxy), así que CORS solo se
// habilita si se configura CORS_ORIGIN explícitamente.
if (config.corsOrigins.length > 0) {
  app.use(cors({ origin: config.corsOrigins, credentials: true }));
}

app.use(express.json());
app.use(cookieParser());

// Registro de acceso: método, ruta, código, duración y usuario (nunca el cuerpo)
if (process.env.NODE_ENV !== "test") {
  app.use((req, res, next) => {
    const inicio = Date.now();
    res.on("finish", () => {
      const usuario = req.user ? ` usuario=${req.user.id}` : "";
      console.log(
        `[${new Date().toISOString()}] ${req.method} ${req.originalUrl} ${res.statusCode} ${Date.now() - inicio}ms${usuario}`
      );
    });
    next();
  });
}

// Rutas públicas
app.get("/health", (_req, res) => res.json({ ok: true }));
app.use("/auth", routerAuth);

// Todo lo que sigue exige sesión. Usuarios: solo ADMIN. Escrituras: ADMIN o WAREHOUSE.
app.use(requerirSesion);
app.use("/usuarios", requerirRol("ADMIN"));
app.use(soloLecturaSalvoEscritores);

app.use(require("./routes/productos"));
app.use(require("./routes/movimientos"));
app.use(require("./routes/ingresos"));
app.use(require("./routes/proyectos"));
app.use(require("./routes/devoluciones"));
app.use(require("./routes/proveedores"));
app.use(require("./routes/catalogos"));
app.use(require("./routes/reportes"));
app.use(require("./routes/usuarios"));

app.use((_req, res) => {
  res.status(404).json({ error: "Ruta no encontrada." });
});

// Respuesta genérica al cliente; el detalle queda solo en el log del servidor
app.use((err, req, res, _next) => {
  if (err.type === "entity.parse.failed") {
    return res
      .status(400)
      .json({ error: "El cuerpo de la petición no es JSON válido." });
  }
  // Errores 4xx propios de Express/body-parser (p. ej. 413 cuerpo demasiado grande)
  if (err.expose && err.status >= 400 && err.status < 500) {
    return res.status(err.status).json({
      error:
        err.type === "entity.too.large"
          ? "La petición es demasiado grande."
          : "Petición inválida.",
    });
  }
  console.error(`[${req.method} ${req.originalUrl}] Error no controlado:`, err);
  res.status(500).json({ error: "Error interno del servidor." });
});

module.exports = app;
