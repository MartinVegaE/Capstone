// Punto de entrada: `node index.js` levanta la API definida en app.js.
const config = require("./config");
const app = require("./app");
const prisma = require("./db");

if (require.main === module) {
  const server = app.listen(config.port, "0.0.0.0", () => {
    console.log(`API en http://0.0.0.0:${config.port}`);
  });

  // Docker detiene el contenedor con SIGTERM: terminar las peticiones en curso
  // y cerrar las conexiones a la base de datos antes de salir.
  const cerrar = (senal) => {
    console.log(`${senal} recibido: cerrando la API...`);
    server.close(async () => {
      await prisma.$disconnect();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on("SIGTERM", () => cerrar("SIGTERM"));
  process.on("SIGINT", () => cerrar("SIGINT"));
}

module.exports = app;
