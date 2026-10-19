// Utilidades de test: base de datos aislada (schema "test") y usuarios de prueba.
// Debe importarse ANTES que la app, porque fija DATABASE_URL.
require("dotenv").config({ quiet: true });
const { execSync } = require("node:child_process");
const path = require("node:path");

function urlDeTest() {
  if (process.env.TEST_DATABASE_URL) return process.env.TEST_DATABASE_URL;
  const base = process.env.DATABASE_URL;
  if (!base) throw new Error("Define DATABASE_URL o TEST_DATABASE_URL para correr los tests.");
  const url = new URL(base);
  url.searchParams.set("schema", "test");
  return url.toString();
}

const TEST_URL = urlDeTest();
if (new URL(TEST_URL).searchParams.get("schema") !== "test" && !process.env.TEST_DATABASE_URL) {
  throw new Error("Los tests solo corren sobre el schema 'test' para no tocar datos reales.");
}
process.env.DATABASE_URL = TEST_URL;
process.env.NODE_ENV = "test";
process.env.JWT_SECRET ||= "secreto-de-test-con-mas-de-32-caracteres!!";

const request = require("supertest");
const bcrypt = require("bcryptjs");
const prisma = require("../db");
const app = require("../index");

const PASSWORD = "clave-de-prueba-123";

async function prepararBaseDeDatos() {
  execSync("npx prisma migrate deploy", {
    cwd: path.join(__dirname, ".."),
    env: { ...process.env, DATABASE_URL: TEST_URL },
    stdio: "pipe",
  });

  const tablas = await prisma.$queryRawUnsafe(
    `SELECT tablename FROM pg_tables
     WHERE schemaname = current_schema() AND tablename <> '_prisma_migrations'`
  );
  if (tablas.length > 0) {
    const lista = tablas.map((t) => `"${t.tablename}"`).join(", ");
    await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${lista} RESTART IDENTITY CASCADE`);
  }
}

async function crearUsuario(email, role, extra = {}) {
  return prisma.user.create({
    data: {
      email,
      role,
      passwordHash: await bcrypt.hash(PASSWORD, 4),
      ...extra,
    },
  });
}

// Devuelve un agente de supertest con la cookie de sesión ya puesta
async function iniciarSesion(email, password = PASSWORD) {
  const agente = request.agent(app);
  const res = await agente.post("/auth/login").send({ email, password });
  if (res.status !== 200) {
    throw new Error(`Login de ${email} falló: ${res.status} ${JSON.stringify(res.body)}`);
  }
  return agente;
}

module.exports = {
  app,
  prisma,
  request,
  PASSWORD,
  prepararBaseDeDatos,
  crearUsuario,
  iniciarSesion,
};
