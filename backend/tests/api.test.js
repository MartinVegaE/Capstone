const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { prisma, prepararBaseDeDatos, crearUsuario, iniciarSesion } = require("./helpers");
const { csvEscape, celdaCsv } = require("../lib/csv");

let agente;

before(async () => {
  await prepararBaseDeDatos();
  await crearUsuario("bodega@test.cl", "WAREHOUSE");
  agente = await iniciarSesion("bodega@test.cl");
});

after(async () => {
  await prisma.$disconnect();
});

describe("Rutas y parámetros", () => {
  it("rechaza ids que no son enteros positivos con 400", async () => {
    for (const ruta of ["/productos/abc", "/proyectos/1.5", "/proveedores/-3", "/subcategorias/0"]) {
      const res = await agente.get(ruta).expect(400);
      assert.equal(res.body.error, "ID inválido.");
    }
  });

  it("responde 404 en JSON para rutas inexistentes", async () => {
    const res = await agente.get("/no-existe").expect(404);
    assert.equal(res.body.error, "Ruta no encontrada.");
  });

  it("un recurso inexistente responde 404 sin detalles internos", async () => {
    const res = await agente.put("/proyectos/999999").send({ nombre: "X" }).expect(404);
    assert.doesNotMatch(JSON.stringify(res.body), /prisma|invocation|\.js/i);
  });
});

describe("Validación de proveedores, proyectos y bodegas", () => {
  it("proveedores: exige nombre, valida email y largos; acepta el alias 'name'", async () => {
    await agente.post("/proveedores").send({ rut: "1-9" }).expect(400);
    const email = await agente.post("/proveedores").send({ nombre: "A", email: "no-es-email" }).expect(400);
    assert.equal(email.body.error, "Email inválido.");
    await agente.post("/proveedores").send({ nombre: "A", rut: "9".repeat(30) }).expect(400);

    const creado = await agente.post("/proveedores").send({ name: "  Proveedor Alias  ", activo: "false" }).expect(201);
    assert.equal(creado.body.nombre, "Proveedor Alias");
    assert.equal(creado.body.activo, false);
  });

  it("proyectos: el nombre/código duplicado responde 409 y 'false' no se toma como verdadero", async () => {
    const p = await agente.post("/proyectos").send({ nombre: "Obra Sur", codigo: "S-1", activo: "false" }).expect(201);
    assert.equal(p.body.activo, false);

    await agente.post("/proyectos").send({ nombre: "Obra Sur" }).expect(409);
    const otro = await agente.post("/proyectos").send({ nombre: "Obra Este" }).expect(201);
    await agente.put(`/proyectos/${otro.body.id}`).send({ nombre: "Obra Sur" }).expect(409);
  });

  it("PATCH /proyectos/:id/activo sin cuerpo responde 400, no 500", async () => {
    const p = await prisma.proyecto.findFirst();
    await agente.patch(`/proyectos/${p.id}/activo`).expect(400);
    await agente.patch(`/proyectos/${p.id}/activo`).send({ activo: true }).expect(200);
  });

  it("bodegas: exige nombre y acepta los alias antiguos de código", async () => {
    await agente.post("/bodegas").send({ codigo: "B-2" }).expect(400);
    const b = await agente.post("/bodegas").send({ name: "Bodega 2", code: "B-2" }).expect(201);
    assert.equal(b.body.codigo, "B-2");
  });
});

describe("CSV", () => {
  it("neutraliza fórmulas en textos, sin tocar números", () => {
    assert.equal(celdaCsv("=HYPERLINK(\"http://x\")"), "\"'=HYPERLINK(\"\"http://x\"\")\"");
    assert.equal(celdaCsv("@SUM(A1)"), "\"'@SUM(A1)\"");
    assert.equal(celdaCsv("+56 9 1234"), "\"'+56 9 1234\"");
    assert.equal(celdaCsv(-5), "\"-5\"");
    assert.equal(celdaCsv("16630.00"), "\"16630.00\"");
    assert.equal(csvEscape("-12.5"), "-12.5");
    assert.equal(csvEscape("a,b"), "\"a,b\"");
    assert.equal(csvEscape("línea 1\r\nlínea 2"), "\"línea 1\nlínea 2\"");
  });

  it("el reporte de centros de costo no exporta fórmulas ejecutables", async () => {
    await agente.post("/proyectos").send({ nombre: "=cmd|' /C calc'!A0" }).expect(201);
    const res = await agente.get("/reportes/centros_costo.csv").expect(200);
    assert.match(res.text, /'=cmd/);
    assert.doesNotMatch(res.text, /(^|,)"?=cmd/m);
  });
});
