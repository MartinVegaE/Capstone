// prisma/seed.js
// Datos base para una instalación nueva (idempotente: se puede ejecutar varias veces).
// Uso: npm run db:seed
require("dotenv").config();
const { PrismaClient } = require("@prisma/client");
const bcrypt = require("bcryptjs");
const { problemaConPassword } = require("../passwords");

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

// Deja la cuenta de SEED_ADMIN_EMAIL como ADMIN activo con la clave de SEED_ADMIN_PASSWORD,
// aunque ya exista (p. ej. importada con una clave antigua).
async function seedAdmin() {
  const email = (process.env.SEED_ADMIN_EMAIL || "").trim().toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD || "";

  if (!email || !password) {
    console.warn(
      "⚠️  SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD no están definidos: no se crea el administrador."
    );
    return;
  }
  const problema = problemaConPassword(password, email);
  if (problema) {
    throw new Error(`SEED_ADMIN_PASSWORD no es válida: ${problema}`);
  }

  const existente = await prisma.user.findUnique({ where: { email } });
  if (!existente) {
    await prisma.user.create({
      data: { email, passwordHash: await bcrypt.hash(password, 10), role: "ADMIN" },
    });
    console.log(`  - Administrador creado: ${email}`);
    return;
  }

  const claveVigente = await bcrypt.compare(password, existente.passwordHash).catch(() => false);
  if (claveVigente && existente.role === "ADMIN" && existente.isActive) {
    console.log(`  - Administrador ${email} ya está al día.`);
    return;
  }

  await prisma.user.update({
    where: { id: existente.id },
    data: {
      role: "ADMIN",
      isActive: true,
      ...(claveVigente ? {} : { passwordHash: await bcrypt.hash(password, 10) }),
      tokenVersion: { increment: 1 },
    },
  });
  console.log(`  - Administrador ${email} actualizado (rol, estado y contraseña).`);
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
