// En su propio archivo: node --test ejecuta cada archivo en un proceso aparte,
// así el contador del limitador no se mezcla con los otros tests.
const { it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const {
  app,
  prisma,
  request,
  PASSWORD,
  prepararBaseDeDatos,
  crearUsuario,
} = require("./helpers");

before(async () => {
  await prepararBaseDeDatos();
  await crearUsuario("admin@test.cl", "ADMIN");
});

after(async () => {
  await prisma.$disconnect();
});

it("bloquea el login tras 10 intentos fallidos", async () => {
  for (let i = 0; i < 10; i++) {
    await request(app)
      .post("/auth/login")
      .send({ email: "admin@test.cl", password: `incorrecta-${i}` })
      .expect(401);
  }

  const bloqueado = await request(app)
    .post("/auth/login")
    .send({ email: "admin@test.cl", password: PASSWORD })
    .expect(429);
  assert.match(bloqueado.body.error, /Demasiados intentos/);
});
