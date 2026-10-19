// Cliente Prisma compartido por toda la API (un solo pool de conexiones).
const { PrismaClient } = require("@prisma/client");

const prisma = new PrismaClient();

module.exports = prisma;
