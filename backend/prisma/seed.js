// prisma/seed.js
// Datos base para una instalación nueva (idempotente: se puede ejecutar varias veces).
// Uso: npm run db:seed
require("dotenv").config();
const { PrismaClient } = require("@prisma/client");
const bcrypt = require("bcryptjs");

const prisma = new PrismaClient();

const CATEGORIAS = [
  {
    codigo: "EXT",
    nombre: "Extinción",
    subcategorias: ["Bombas de impulsión", "Fitting", "Sprinkler"],
  },
  {
    codigo: "DET",
    nombre: "Detección",
    subcategorias: ["Sensores", "Centrales", "Tuberías EMT", "Cajas de distribución"],
  },
  {
    codigo: "ACF",
    nombre: "Activo fijo",
    subcategorias: ["Cajones de trabajo", "Herramientas menores", "Escaleras", "Nipleras"],
  },
  {
    codigo: "FUN",
    nombre: "Fungibles",
    subcategorias: ["EPP"],
  },
];

async function seedCatalogo() {
  // Bodega principal: ingresos, salidas y devoluciones operan sobre ella
  await prisma.bodega.upsert({
    where: { nombre: "Bodega principal" },
    update: {},
    create: {
      nombre: "Bodega principal",
      codigo: "BODEGA_PRINCIPAL",
      esPrincipal: true,
      ubicacion: "Casa matriz",
    },
  });

  // Proveedor especial para cargar el stock inicial
  await prisma.proveedor.upsert({
    where: { rut: "BODEGA_INICIAL" },
    update: {},
    create: { nombre: "Bodega inicial", rut: "BODEGA_INICIAL" },
  });

  for (const cat of CATEGORIAS) {
    const categoria = await prisma.categoria.upsert({
      where: { codigo: cat.codigo },
      update: { nombre: cat.nombre },
      create: { codigo: cat.codigo, nombre: cat.nombre },
    });

    for (const nombre of cat.subcategorias) {
      await prisma.subcategoria.upsert({
        where: { categoriaId_nombre: { categoriaId: categoria.id, nombre } },
        update: {},
        create: { nombre, categoriaId: categoria.id },
      });
    }
  }
}

async function seedAdmin() {
  const email = (process.env.SEED_ADMIN_EMAIL || "").trim().toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD || "";

  if (!email || !password) {
    console.warn(
      "⚠️  SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD no están definidos: no se crea el administrador."
    );
    return;
  }
  if (password.length < 12) {
    throw new Error("SEED_ADMIN_PASSWORD debe tener al menos 12 caracteres.");
  }

  const existente = await prisma.user.findUnique({ where: { email } });
  if (existente) {
    console.log(`  - Administrador ${email} ya existe (no se modifica).`);
    return;
  }

  await prisma.user.create({
    data: {
      email,
      passwordHash: await bcrypt.hash(password, 10),
      role: "ADMIN",
    },
  });
  console.log(`  - Administrador creado: ${email}`);
}

async function main() {
  await seedCatalogo();
  console.log("✅ Catálogo base listo (bodega principal, categorías y subcategorías).");
  await seedAdmin();
}

main()
  .catch((e) => {
    console.error("❌ Error en seed:", e.message || e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
