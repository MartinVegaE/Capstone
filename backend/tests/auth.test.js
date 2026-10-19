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

let admin, bodega, chofer;

before(async () => {
  await prepararBaseDeDatos();
  admin = await crearUsuario("admin@test.cl", "ADMIN");
  bodega = await crearUsuario("bodega@test.cl", "WAREHOUSE");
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

describe("Login", () => {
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

  it("emite una cookie httpOnly SameSite=Strict y no expone el hash", async () => {
    const res = await request(app)
      .post("/auth/login")
      .send({ email: "ADMIN@test.cl ", password: PASSWORD })
      .expect(200);

    assert.deepEqual(res.body.user, { id: admin.id, email: "admin@test.cl", role: "ADMIN" });
    const cookie = res.headers["set-cookie"].join(";");
    assert.match(cookie, /fs_session=/);
    assert.match(cookie, /HttpOnly/i);
    assert.match(cookie, /SameSite=Strict/i);
  });

  it("/auth/me devuelve el usuario de la sesión", async () => {
    const agente = await iniciarSesion("bodega@test.cl");
    const res = await agente.get("/auth/me").expect(200);
    assert.equal(res.body.user.role, "WAREHOUSE");
    await request(app).get("/auth/me").expect(401);
  });

  it("rechaza tokens manipulados, firmados con otro secreto o sin firma", async () => {
    const otroSecreto = jwt.sign({ sub: String(admin.id), tv: 0 }, "otro-secreto-de-al-menos-32-caracteres");
    const sinFirma = jwt.sign({ sub: String(admin.id), tv: 0 }, null, { algorithm: "none" });

    for (const token of ["basura", otroSecreto, sinFirma]) {
      await request(app)
        .get("/productos")
        .set("Cookie", `fs_session=${token}`)
        .expect(401);
    }
  });

  it("logout borra la sesión", async () => {
    const agente = await iniciarSesion("bodega@test.cl");
    await agente.post("/auth/logout").expect(204);
    await agente.get("/auth/me").expect(401);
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
      .send({ email: "x@test.cl", role: "ADMIN", password: "12345678" })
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
  it("valida rol, email y largo de contraseña", async () => {
    const agenteAdmin = await iniciarSesion("admin@test.cl");
    await agenteAdmin
      .post("/usuarios")
      .send({ email: "nuevo@test.cl", role: "SUPERADMIN", password: "12345678" })
      .expect(400);
    await agenteAdmin
      .post("/usuarios")
      .send({ email: "no-es-email", role: "DRIVER", password: "12345678" })
      .expect(400);
    await agenteAdmin
      .post("/usuarios")
      .send({ email: "nuevo@test.cl", role: "DRIVER", password: "corta" })
      .expect(400);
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
      .send({ password: "nueva-clave-chofer" })
      .expect(200);

    await agenteChofer.get("/productos").expect(401);
    await iniciarSesion("chofer@test.cl", "nueva-clave-chofer");
  });

  it("cambiar la propia contraseña mantiene la sesión", async () => {
    const admin2 = await crearUsuario("admin2@test.cl", "ADMIN");
    const agente = await iniciarSesion("admin2@test.cl");
    await agente
      .put(`/usuarios/${admin2.id}`)
      .send({ password: "otra-clave-admin2" })
      .expect(200);
    await agente.get("/auth/me").expect(200);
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
});
