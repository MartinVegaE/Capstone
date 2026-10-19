// Cliente Prisma compartido por toda la API (un solo pool de conexiones).
const { PrismaClient } = require("@prisma/client");

// "minimal": los mensajes de error no incluyen rutas ni fragmentos de código
const prisma = new PrismaClient({ errorFormat: "minimal" });

module.exports = prisma;
