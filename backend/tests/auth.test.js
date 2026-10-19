const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const jwt = require("jsonwebtoken");
const {
  app,
  prisma,
  request,
  PASSWORD,
  prepararBaseDeDatos,
  crearUsuario,
  iniciarSesion,
} = require("./helpers");

let admin, chofer;
const ahora = () => Math.floor(Date.now() / 1000);

function tokenDe(user, claims = {}) {
  const t = ahora();
  return jwt.sign(
    { sub: String(user.id), tv: user.tokenVersion, at: t, exp: t + 30 * 60, ...claims },
    process.env.JWT_SECRET
  );
}

function cookieDeSesion(res) {
  return (res.headers["set-cookie"] || []).find((c) => c.startsWith("fs_session="));
}

before(async () => {
  await prepararBaseDeDatos();
  admin = await crearUsuario("admin@test.cl", "ADMIN");
  await crearUsuario("bodega@test.cl", "WAREHOUSE");
  chofer = await crearUsuario("chofer@test.cl", "DRIVER");
});

after(async () => {
  await prisma.$disconnect();
});

describe("Rutas públicas y sin sesión", () => {
  it("/health responde sin sesión", async () => {
    await request(app).get("/health").expect(200);
  });

  it("las rutas de datos exigen sesión", async () => {
    await request(app).get("/productos").expect(401);
    await request(app).post("/proveedores").send({ nombre: "X" }).expect(401);
    await request(app).get("/reportes/ppp.csv").expect(401);
  });

  it("agrega cabeceras de seguridad y oculta X-Powered-By", async () => {
    const res = await request(app).get("/health");
    assert.equal(res.headers["x-content-type-options"], "nosniff");
    assert.equal(res.headers["x-powered-by"], undefined);
  });
});

describe("Login y sesión", () => {
  it("rechaza contraseña incorrecta y email inexistente con el mismo mensaje", async () => {
    const malaClave = await request(app)
      .post("/auth/login")
      .send({ email: "admin@test.cl", password: "incorrecta" })
      .expect(401);
    const sinUsuario = await request(app)
      .post("/auth/login")
      .send({ email: "nadie@test.cl", password: "incorrecta" })
      .expect(401);
    assert.deepEqual(malaClave.body, sinUsuario.body);
  });

  it("valida que vengan email y contraseña", async () => {
    await request(app).post("/auth/login").send({ email: "admin@test.cl" }).expect(400);
    await request(app)
      .post("/auth/login")
      .send({ email: ["admin@test.cl"], password: PASSWORD })
      .expect(400);
  });

  it("no acepta cuentas con contraseñas guardadas en texto plano", async () => {
    await prisma.user.create({
      data: { email: "legado@test.cl", role: "ADMIN", passwordHash: "clave-plana-antigua" },
    });
    await request(app)
      .post("/auth/login")
      .send({ email: "legado@test.cl", password: "clave-plana-antigua" })
      .expect(401);
  });

  it("emite una cookie de sesión httpOnly SameSite=Strict, sin vencimiento persistente", async () => {
    const res = await request(app)
      .post("/auth/login")
      .send({ email: "ADMIN@test.cl ", password: PASSWORD })
      .expect(200);

    assert.deepEqual(res.body.user, { id: admin.id, email: "admin@test.cl", role: "ADMIN" });
    const cookie = cookieDeSesion(res);
    assert.match(cookie, /HttpOnly/i);
    assert.match(cookie, /SameSite=Strict/i);
    assert.doesNotMatch(cookie, /Max-Age|Expires/i);
  });

  it("/auth/me devuelve el usuario de la sesión", async () => {
    const agente = await iniciarSesion("bodega@test.cl");
    const res = await agente.get("/auth/me").expect(200);
    assert.equal(res.body.user.role, "WAREHOUSE");
    await request(app).get("/auth/me").expect(401);
  });

  it("rechaza tokens manipulados, firmados con otro secreto, sin firma o sin hora de inicio", async () => {
    const otroSecreto = jwt.sign({ sub: String(admin.id), tv: 0, at: ahora() }, "otro-secreto-de-al-menos-32-caracteres");
    const sinFirma = jwt.sign({ sub: String(admin.id), tv: 0, at: ahora() }, null, { algorithm: "none" });
    const sinInicio = jwt.sign({ sub: String(admin.id), tv: 0 }, process.env.JWT_SECRET, { expiresIn: "5m" });

    for (const token of ["basura", otroSecreto, sinFirma, sinInicio]) {
      await request(app).get("/productos").set("Cookie", `fs_session=${token}`).expect(401);
    }
  });

  it("renueva la sesión con el uso, pero no más allá del tope absoluto", async () => {
    const usuario = await prisma.user.findUnique({ where: { id: admin.id } });

    // A la mitad de la ventana de inactividad: se renueva
    const porVencer = tokenDe(usuario, { at: ahora() - 20 * 60, exp: ahora() + 5 * 60 });
    const renovada = await request(app)
      .get("/auth/me")
      .set("Cookie", `fs_session=${porVencer}`)
      .expect(200);
    assert.ok(cookieDeSesion(renovada), "debería emitir una cookie renovada");

    // Pasado el tope de horas desde el login: no se renueva
    const vieja = tokenDe(usuario, { at: ahora() - 11 * 3600, exp: ahora() + 5 * 60 });
    const sinRenovar = await request(app)
      .get("/auth/me")
      .set("Cookie", `fs_session=${vieja}`)
      .expect(200);
    assert.equal(cookieDeSesion(sinRenovar), undefined);
  });

  it("logout revoca el token aunque alguien lo haya copiado", async () => {
    const login = await request(app)
      .post("/auth/login")
      .send({ email: "bodega@test.cl", password: PASSWORD })
      .expect(200);
    const cookie = cookieDeSesion(login).split(";")[0];

    await request(app).get("/auth/me").set("Cookie", cookie).expect(200);
    await request(app).post("/auth/logout").set("Cookie", cookie).expect(204);
    await request(app).get("/auth/me").set("Cookie", cookie).expect(401);
  });
});

describe("Permisos por rol", () => {
  it("solo ADMIN accede a /usuarios (sin importar mayúsculas o barra final)", async () => {
    const agenteBodega = await iniciarSesion("bodega@test.cl");
    for (const ruta of ["/usuarios", "/USUARIOS", "/Usuarios/", `/usuarios/${admin.id}`]) {
      await agenteBodega.get(ruta).expect(403);
    }
    await agenteBodega
      .post("/usuarios")
      .send({ email: "x@test.cl", role: "ADMIN", password: "una-clave-larga-123" })
      .expect(403);

    const agenteAdmin = await iniciarSesion("admin@test.cl");
    const res = await agenteAdmin.get("/usuarios").expect(200);
    assert.ok(res.body.every((u) => u.passwordHash === undefined));
  });

  it("WAREHOUSE puede escribir; DRIVER solo lee", async () => {
    const agenteBodega = await iniciarSesion("bodega@test.cl");
    await agenteBodega.post("/proveedores").send({ nombre: "Proveedor A" }).expect(201);

    const agenteChofer = await iniciarSesion("chofer@test.cl");
    await agenteChofer.get("/productos").expect(200);
    await agenteChofer.get("/proveedores").expect(200);
    await agenteChofer.post("/proveedores").send({ nombre: "Proveedor B" }).expect(403);
    await agenteChofer.delete("/proveedores/1").expect(403);
  });
});

describe("Gestión de usuarios", () => {
  it("valida rol, email y la política de contraseñas", async () => {
    const agenteAdmin = await iniciarSesion("admin@test.cl");
    const crear = (body) => agenteAdmin.post("/usuarios").send(body);

    await crear({ email: "nuevo@test.cl", role: "SUPERADMIN", password: "una-clave-larga-123" }).expect(400);
    await crear({ email: "no-es-email", role: "DRIVER", password: "una-clave-larga-123" }).expect(400);
    await crear({ email: "nuevo@test.cl", role: "DRIVER", password: "corta-1234" }).expect(400);
    await crear({ email: "nuevo@test.cl", role: "DRIVER", password: "nuevo-2026-inventario" }).expect(400);
    await crear({ email: "nuevo@test.cl", role: "DRIVER", password: "ñ".repeat(40) }).expect(400);
    await crear({ email: "nuevo@test.cl", role: "DRIVER", password: "una-clave-larga-123" }).expect(201);
  });

  it("desactivar a un usuario corta su sesión abierta y su login", async () => {
    const agenteAdmin = await iniciarSesion("admin@test.cl");
    const usuario = await crearUsuario("temporal@test.cl", "SUPERVISOR");
    const agenteTemporal = await iniciarSesion("temporal@test.cl");
    await agenteTemporal.get("/productos").expect(200);

    await agenteAdmin.put(`/usuarios/${usuario.id}`).send({ isActive: false }).expect(200);

    await agenteTemporal.get("/productos").expect(401);
    await request(app)
      .post("/auth/login")
      .send({ email: "temporal@test.cl", password: PASSWORD })
      .expect(401);
  });

  it("cambiar la contraseña de otro usuario cierra sus sesiones", async () => {
    const agenteAdmin = await iniciarSesion("admin@test.cl");
    const agenteChofer = await iniciarSesion("chofer@test.cl");

    await agenteAdmin
      .put(`/usuarios/${chofer.id}`)
      .send({ password: "otra-clave-segura-123" })
      .expect(200);

    await agenteChofer.get("/productos").expect(401);
    await iniciarSesion("chofer@test.cl", "otra-clave-segura-123");
  });

  it("la propia contraseña solo se cambia dando la actual", async () => {
    const admin2 = await crearUsuario("admin2@test.cl", "ADMIN");
    const agente = await iniciarSesion("admin2@test.cl");
    const otraSesion = await iniciarSesion("admin2@test.cl");

    // Por /usuarios no: una sesión tomada no debe bastar para quedarse con la cuenta
    await agente.put(`/usuarios/${admin2.id}`).send({ password: "intento-de-toma-123" }).expect(409);
    await agente.put(`/usuarios/${admin2.id}`).send({ email: "otro@test.cl" }).expect(409);

    await agente
      .post("/auth/cambiar-password")
      .send({ actual: "incorrecta", nueva: "nueva-clave-segura-1" })
      .expect(400);
    await agente
      .post("/auth/cambiar-password")
      .send({ actual: PASSWORD, nueva: "nueva-clave-segura-1" })
      .expect(200);

    await agente.get("/auth/me").expect(200);
    await otraSesion.get("/auth/me").expect(401);
    await iniciarSesion("admin2@test.cl", "nueva-clave-segura-1");
  });

  it("un admin no puede eliminarse, desactivarse ni quitarse el rol a sí mismo", async () => {
    const agenteAdmin = await iniciarSesion("admin@test.cl");
    await agenteAdmin.delete(`/usuarios/${admin.id}`).expect(409);
    await agenteAdmin.put(`/usuarios/${admin.id}`).send({ isActive: false }).expect(409);
    await agenteAdmin.put(`/usuarios/${admin.id}`).send({ role: "DRIVER" }).expect(409);
    await agenteAdmin.get("/auth/me").expect(200);
  });
});

describe("Errores", () => {
  it("JSON inválido responde 400 sin detalles internos", async () => {
    const agenteAdmin = await iniciarSesion("admin@test.cl");
    const res = await agenteAdmin
      .post("/proveedores")
      .set("Content-Type", "application/json")
      .send("{malformado")
      .expect(400);
    assert.equal(res.body.error, "El cuerpo de la petición no es JSON válido.");
  });

  it("un cuerpo demasiado grande responde 413, no 500", async () => {
    const agenteAdmin = await iniciarSesion("admin@test.cl");
    await agenteAdmin
      .post("/proveedores")
      .send({ nombre: "x".repeat(200 * 1024) })
      .expect(413);
  });
});
