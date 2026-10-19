const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { prisma, prepararBaseDeDatos, crearUsuario, iniciarSesion } = require("./helpers");

let bodeguero, admin, agente, agenteAdmin;
let sub, proveedor, proveedorInactivo, obra, obraCerrada;

async function producto(sku) {
  return prisma.producto.findUnique({ where: { sku } });
}

// Stock de cada producto = entradas - salidas registradas en StockMovimiento
async function verificarKardex() {
  const filas = await prisma.$queryRaw`
    SELECT p.sku, p.stock,
           COALESCE(SUM(CASE WHEN m.tipo = 'IN' THEN m.cantidad
                             WHEN m.tipo = 'OUT' THEN -m.cantidad ELSE 0 END), 0)::int AS kardex
    FROM "Producto" p LEFT JOIN "StockMovimiento" m ON m."productoId" = p.id
    GROUP BY p.id`;
  for (const f of filas) {
    assert.equal(f.stock, f.kardex, `el kardex de ${f.sku} no cuadra con su stock`);
  }
}

function ingreso(items, extra = {}) {
  return agente
    .post("/ingresos")
    .send({ proveedorId: proveedor.id, tipoDocumento: "FACTURA", numeroDocumento: "F-1", items, ...extra });
}

before(async () => {
  await prepararBaseDeDatos();
  admin = await crearUsuario("admin@test.cl", "ADMIN");
  bodeguero = await crearUsuario("bodega@test.cl", "WAREHOUSE");

  const categoria = await prisma.categoria.create({ data: { codigo: "EXT", nombre: "Extinción" } });
  sub = await prisma.subcategoria.create({ data: { nombre: "Sprinkler", categoriaId: categoria.id } });
  await prisma.bodega.create({ data: { nombre: "Bodega principal", esPrincipal: true } });
  proveedor = await prisma.proveedor.create({ data: { nombre: "Proveedor Uno", rut: "1-9" } });
  proveedorInactivo = await prisma.proveedor.create({ data: { nombre: "Viejo", activo: false } });
  obra = await prisma.proyecto.create({ data: { nombre: "Obra Norte", codigo: "P-1" } });
  obraCerrada = await prisma.proyecto.create({ data: { nombre: "Obra Cerrada", activo: false } });

  agente = await iniciarSesion("bodega@test.cl");
  agenteAdmin = await iniciarSesion("admin@test.cl");
});

after(async () => {
  await prisma.$disconnect();
});

describe("Ingresos y PPP", () => {
  it("crea el producto nuevo con su subcategoría y registra stock, PPP y usuario", async () => {
    await ingreso([
      { sku: "EXT-1", nombre: "Rociador", categoriaCodigo: "EXT", subcategoriaId: sub.id, cantidad: 10, costoUnitario: 1000 },
    ]).expect(201);

    const p = await producto("EXT-1");
    assert.equal(p.stock, 10);
    assert.equal(Number(p.ppp), 1000);
    assert.equal(p.subcategoriaId, sub.id);

    const ing = await prisma.ingreso.findFirst({ where: { numeroDocumento: "F-1" } });
    assert.equal(ing.usuarioId, bodeguero.id);
    const mov = await prisma.stockMovimiento.findFirst({ where: { productoId: p.id } });
    assert.equal(mov.usuarioId, bodeguero.id);
  });

  it("recalcula el PPP ponderado con una segunda compra", async () => {
    await ingreso([{ sku: "EXT-1", cantidad: 30, costoUnitario: 2000 }]).expect(201);
    const p = await producto("EXT-1");
    assert.equal(p.stock, 40);
    // (10 × 1000 + 30 × 2000) / 40
    assert.equal(Number(p.ppp), 1750);
  });

  it("acepta los alias GUIA y NC del formulario como tipo de documento", async () => {
    await ingreso([{ sku: "EXT-1", cantidad: 1, costoUnitario: 1750 }], { tipoDocumento: "GUIA", numeroDocumento: "G-1" }).expect(201);
    const ing = await prisma.ingreso.findFirst({ where: { numeroDocumento: "G-1" } });
    assert.equal(ing.tipoDocumento, "GUIA_DESPACHO");
    await ingreso([{ sku: "EXT-1", cantidad: 1, costoUnitario: 1 }], { tipoDocumento: "INVENTADO" }).expect(400);
    // Deja el stock como estaba para los tests siguientes
    await agente.patch(`/productos/${(await producto("EXT-1")).id}`).send({ stock: 40, motivo: "Ajuste de test" }).expect(200);
  });

  it("GET /productos busca por SKU o nombre con ?q=", async () => {
    const res = await agente.get("/productos").query({ q: "rocia" }).expect(200);
    assert.deepEqual(res.body.map((p) => p.sku), ["EXT-1"]);
    const todos = await agente.get("/productos").expect(200);
    assert.ok(todos.body.length >= 1);
  });

  it("acepta costos con 2 decimales", async () => {
    await ingreso([{ sku: "EXT-D", nombre: "Codo", categoriaCodigo: "EXT", cantidad: 1, costoUnitario: 19.99 }]).expect(201);
    assert.equal(Number((await producto("EXT-D")).ppp), 19.99);
  });

  it("valida cantidades, costos y proveedor, y no crea proveedores al vuelo", async () => {
    const proveedoresAntes = await prisma.proveedor.count();
    const base = { sku: "EXT-1", cantidad: 1, costoUnitario: 10 };

    await ingreso([{ ...base, costoUnitario: -1 }]).expect(400);
    await ingreso([{ ...base, cantidad: 1.5 }]).expect(400);
    await ingreso([{ ...base, costoUnitario: 10.555 }]).expect(400);
    await ingreso([{ ...base, cantidad: "abc" }]).expect(400);
    await agente
      .post("/ingresos")
      .send({ proveedor: { nombre: "Proveedor Nuevo" }, items: [base] })
      .expect(400);
    await ingreso([base], { proveedorId: proveedorInactivo.id }).expect(400);

    assert.equal(await prisma.proveedor.count(), proveedoresAntes);
    assert.equal((await producto("EXT-1")).stock, 40);
  });
});

describe("Salidas, retornos y devoluciones", () => {
  it("la salida descuenta stock sin tocar el PPP y agrupa SKU repetidos", async () => {
    const res = await agente
      .post("/proyectos/salidas")
      .send({ proyectoId: obra.id, documento: "GD-1", items: [{ sku: "EXT-1", cantidad: 5 }, { sku: "EXT-1", cantidad: 3 }] })
      .expect(201);

    const p = await producto("EXT-1");
    assert.equal(p.stock, 32);
    assert.equal(Number(p.ppp), 1750);

    const mov = await prisma.movimientoProyecto.findUnique({
      where: { id: res.body.movimientoId },
      include: { items: true },
    });
    assert.equal(mov.usuarioId, bodeguero.id);
    assert.deepEqual(mov.items.map((i) => i.cantidad), [8]);
  });

  it("rechaza una salida sin stock suficiente sin dejar cambios a medias", async () => {
    const antes = await prisma.movimientoProyecto.count();
    const res = await agente
      .post("/proyectos/salidas")
      .send({ proyectoId: obra.id, items: [{ sku: "EXT-D", cantidad: 1 }, { sku: "EXT-1", cantidad: 1000 }] })
      .expect(409);
    assert.match(res.body.error, /Stock insuficiente/);
    assert.equal(await prisma.movimientoProyecto.count(), antes);
    assert.equal((await producto("EXT-D")).stock, 1);
  });

  it("no permite salidas a proyectos inactivos", async () => {
    await agente
      .post("/proyectos/salidas")
      .send({ proyectoId: obraCerrada.id, items: [{ sku: "EXT-1", cantidad: 1 }] })
      .expect(409);
  });

  it("solo permite retornar lo que salió al proyecto y no ha vuelto", async () => {
    const retornar = (cantidad, proyectoId = obra.id) =>
      agente.post("/proyectos/retornos").send({ proyectoId, items: [{ sku: "EXT-1", cantidad }] });

    await retornar(9).expect(409);
    await retornar(1, obraCerrada.id).expect(409);
    await retornar(8).expect(201);
    await retornar(1).expect(409);

    const p = await producto("EXT-1");
    assert.equal(p.stock, 40);
    assert.equal(Number(p.ppp), 1750);
  });

  it("la devolución a proveedor sin número de documento usa SIN_NUMERO", async () => {
    const res = await agente
      .post("/devoluciones/proveedor")
      .send({ proveedorId: proveedor.id, tipoDocumento: "NC", items: [{ sku: "EXT-1", cantidad: 2 }] })
      .expect(201);

    const dev = await prisma.devolucionProveedor.findUnique({ where: { id: res.body.devolucionId } });
    assert.equal(dev.numeroDocumento, "SIN_NUMERO");
    assert.equal(dev.tipoDocumento, "NOTA_CREDITO");
    assert.equal(dev.usuarioId, bodeguero.id);
    assert.equal((await producto("EXT-1")).stock, 38);
  });
});

describe("Ajustes y kardex", () => {
  it("editar el stock de un producto queda como ajuste con motivo y usuario", async () => {
    const p = await producto("EXT-1");
    await agente.put(`/productos/${p.id}`).send({ stock: 35, nombre: "Rociador colgante" }).expect(200);

    const ajuste = await prisma.stockMovimiento.findFirst({
      where: { productoId: p.id, refTipo: "AJUSTE" },
      orderBy: { id: "desc" },
    });
    assert.equal(ajuste.tipo, "OUT");
    assert.equal(ajuste.cantidad, 3);
    assert.equal(ajuste.usuarioId, bodeguero.id);
    assert.match(ajuste.motivo, /Ajuste manual/);
    assert.equal((await producto("EXT-1")).nombre, "Rociador colgante");
  });

  it("crear un producto con stock inicial registra el movimiento", async () => {
    await agente
      .post("/productos")
      .send({ sku: "EXT-2", nombre: "Válvula", categoriaCodigo: "EXT", proveedorId: proveedor.id, stock: 7 })
      .expect(200);
    const p = await producto("EXT-2");
    const mov = await prisma.stockMovimiento.findFirst({ where: { productoId: p.id } });
    assert.equal(p.stock, 7);
    assert.equal(mov.tipo, "IN");
    assert.equal(mov.cantidad, 7);
    assert.match(mov.motivo, /Stock inicial/);
  });

  it("editar producto: cambia la categoría por código y permite quitar la subcategoría", async () => {
    const det = await prisma.categoria.create({ data: { codigo: "DET", nombre: "Detección" } });
    const p = await producto("EXT-1");
    assert.equal(p.subcategoriaId, sub.id);

    // Quitar la subcategoría enviando null (antes se ignoraba)
    await agente.put(`/productos/${p.id}`).send({ subcategoriaId: null }).expect(200);
    assert.equal((await producto("EXT-1")).subcategoriaId, null);

    // Cambiar de categoría por código (antes no se guardaba)
    await agente.put(`/productos/${p.id}`).send({ categoriaCodigo: "DET" }).expect(200);
    assert.equal((await producto("EXT-1")).categoriaId, det.id);

    // Una subcategoría de otra categoría se rechaza
    await agente.put(`/productos/${p.id}`).send({ subcategoriaId: sub.id }).expect(400);
    await agente.put(`/productos/${p.id}`).send({ categoriaCodigo: "EXT", subcategoriaId: sub.id }).expect(200);
    await agente
      .post("/productos")
      .send({ sku: "DET-X", nombre: "Sensor", categoriaCodigo: "DET", subcategoriaId: sub.id, proveedorId: proveedor.id })
      .expect(400);
  });

  it("PATCH ajusta el stock con el motivo indicado", async () => {
    const p = await producto("EXT-2");
    await agente.patch(`/productos/${p.id}`).send({ stock: 9, motivo: "Conteo físico" }).expect(200);
    await agente.patch(`/productos/${p.id}`).send({ stock: -1 }).expect(400);
    const mov = await prisma.stockMovimiento.findFirst({ where: { productoId: p.id }, orderBy: { id: "desc" } });
    assert.equal(mov.motivo, "Conteo físico");
  });

  it("la base de datos rechaza stock negativo aunque la aplicación falle", async () => {
    const p = await producto("EXT-2");
    await assert.rejects(prisma.producto.update({ where: { id: p.id }, data: { stock: -1 } }));
  });

  it("el kardex cuadra con el stock de todos los productos", async () => {
    await verificarKardex();
  });
});

describe("Concurrencia", () => {
  it("salidas simultáneas no venden más stock del que hay", async () => {
    await ingreso([{ sku: "EXT-3", nombre: "Manguera", categoriaCodigo: "EXT", cantidad: 10, costoUnitario: 100 }]).expect(201);

    const respuestas = await Promise.all(
      Array.from({ length: 6 }, () =>
        agente.post("/proyectos/salidas").send({ proyectoId: obra.id, items: [{ sku: "EXT-3", cantidad: 3 }] })
      )
    );
    const exitosas = respuestas.filter((r) => r.status === 201).length;
    const rechazadas = respuestas.filter((r) => r.status === 409).length;

    assert.equal(exitosas, 3);
    assert.equal(rechazadas, 3);
    assert.equal((await producto("EXT-3")).stock, 1);
    await verificarKardex();
  });
});

describe("Trazabilidad de usuarios y documentos", () => {
  it("corrige datos de cabecera de un ingreso", async () => {
    const ing = await prisma.ingreso.findFirst({ where: { numeroDocumento: "F-1" } });
    await agente.put(`/ingresos/${ing.id}`).send({ numeroDocumento: "F-1001", observacion: "Corregido" }).expect(200);
    const actualizado = await prisma.ingreso.findUnique({ where: { id: ing.id } });
    assert.equal(actualizado.numeroDocumento, "F-1001");
  });

  it("un usuario con movimientos no se puede eliminar, pero sí desactivar", async () => {
    await agenteAdmin.delete(`/usuarios/${bodeguero.id}`).expect(409);
    await agenteAdmin.put(`/usuarios/${bodeguero.id}`).send({ isActive: false }).expect(200);
    assert.ok(await prisma.user.findUnique({ where: { id: bodeguero.id } }));
  });
});
