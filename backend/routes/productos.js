// Catálogo de productos (CRUD, ajustes de stock y búsquedas por SKU/código)
const express = require("express");
const prisma = require("../db");
const { registrarAjuste } = require("../services/stockService");
const { ErrorNegocio, responderError } = require("../errores");

const { validarIdParam } = require("../lib/util");

const router = express.Router();
router.param("id", validarIdParam);

/* =========================
   Productos
   ========================= */
// LISTAR productos. Con ?q= busca por SKU, nombre o código de barras (?limit= tope)
router.get("/productos", async (req, res) => {
  try {
    const q = typeof req.query.q === "string" ? req.query.q.trim().slice(0, 100) : "";
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 0, 0), 200);

    const list = await prisma.producto.findMany({
      where: q
        ? {
            OR: [
              { sku: { contains: q, mode: "insensitive" } },
              { nombre: { contains: q, mode: "insensitive" } },
              { codigoBarras: { contains: q, mode: "insensitive" } },
            ],
          }
        : undefined,
      orderBy: { id: "asc" },
      take: limit || undefined,
      include: {
        proveedor: {
          select: { id: true, nombre: true, rut: true },
        },
        categoria: { select: { codigo: true } },
      },
    });
    // categoriaCodigo plano: el frontend usa "categoria" como texto, no como objeto
    res.json(list.map(({ categoria, ...p }) => ({ ...p, categoriaCodigo: categoria?.codigo ?? null })));
  } catch (e) {
    responderError(res, e, "GET /productos");
  }
});


// CREAR producto
router.post("/productos", async (req, res) => {
  try {

    const {
      sku,
      nombre,
      descripcion,
      categoriaId,
      categoriaCodigo,
      subcategoriaId,
      proveedorId,
      stock,
      stockMinimo,
      ubicacion,
      codigoBarras,
      imagenUrl,
    } = req.body || {};

    if (!sku || !nombre) {
      return res.status(400).json({
        error: "SKU y nombre son obligatorios",
      });
    }

    // ==== Resolver categoría (por id o por código) ====
    let categoriaIdNum = null;

    if (categoriaId !== undefined && categoriaId !== null && categoriaId !== "") {
      const tmp = Number(categoriaId);
      if (Number.isNaN(tmp) || tmp <= 0) {
        return res
          .status(400)
          .json({ error: "categoriaId es obligatorio y debe ser numérico" });
      }
      categoriaIdNum = tmp;
    } else if (categoriaCodigo) {
      const cat = await prisma.categoria.findUnique({
        where: { codigo: String(categoriaCodigo) },
      });

      if (!cat) {
        return res.status(400).json({
          error: `No existe una categoría con código "${categoriaCodigo}". ` +
            `Crea la categoría primero en el catálogo.`,
        });
      }

      categoriaIdNum = cat.id;
    } else {
      return res.status(400).json({
        error:
          "Debes enviar categoriaId o categoriaCodigo para crear el producto.",
      });
    }

    // ==== Subcategoría opcional ====
    let subcategoriaIdNum = null;
    if (subcategoriaId !== undefined && subcategoriaId !== null && subcategoriaId !== "") {
      const tmp = Number(subcategoriaId);
      if (Number.isNaN(tmp) || tmp <= 0) {
        return res.status(400).json({
          error: "subcategoriaId debe ser numérico",
        });
      }
      subcategoriaIdNum = tmp;
    }

    // ==== Proveedor obligatorio ====
    const proveedorIdNum = Number(proveedorId);
    if (!proveedorIdNum || Number.isNaN(proveedorIdNum)) {
      return res.status(400).json({
        error: "proveedorId es obligatorio y debe ser numérico",
      });
    }

    // ==== Stock / stock mínimo ====
    const stockNum = stock !== undefined && stock !== null && stock !== ""
      ? Number(stock)
      : 0;
    const stockMinNum =
      stockMinimo !== undefined && stockMinimo !== null && stockMinimo !== ""
        ? Number(stockMinimo)
        : 0;

    if (!Number.isInteger(stockNum) || stockNum < 0) {
      return res
        .status(400)
        .json({ error: "stock debe ser un número entero mayor o igual a 0" });
    }
    if (!Number.isInteger(stockMinNum) || stockMinNum < 0) {
      return res.status(400).json({
        error: "stockMinimo debe ser un número entero mayor o igual a 0",
      });
    }

    // El stock inicial queda registrado como ajuste, para que el kardex cuadre
    const nuevo = await prisma.$transaction(async (tx) => {
      if (subcategoriaIdNum) {
        const sub = await tx.subcategoria.findUnique({ where: { id: subcategoriaIdNum } });
        if (!sub || sub.categoriaId !== categoriaIdNum) {
          throw new ErrorNegocio(400, "La subcategoría no pertenece a la categoría del producto.");
        }
      }
      const creado = await tx.producto.create({
        data: {
          sku: String(sku).trim(),
          nombre: String(nombre).trim(),
          descripcion: descripcion ? String(descripcion).trim() : null,
          categoriaId: categoriaIdNum,
          subcategoriaId: subcategoriaIdNum,
          proveedorId: proveedorIdNum,
          stock: 0,
          stockMinimo: stockMinNum,
          ubicacion: ubicacion ? String(ubicacion).trim() : null,
          codigoBarras: codigoBarras ? String(codigoBarras).trim() : null,
          imagenUrl: imagenUrl ? String(imagenUrl).trim() : null,
        },
      });
      return registrarAjuste(tx, {
        productoId: creado.id,
        stockNuevo: stockNum,
        motivo: "Stock inicial al crear el producto",
        usuarioId: req.user.id,
      });
    });

    return res.json({ ok: true, data: nuevo });
  } catch (e) {
    if (e?.code === "P2002") {
      const campo = e.meta?.target?.[0] || "campo único";
      return res.status(409).json({ error: `Ya existe un producto con ese ${campo}.` });
    }
    return responderError(res, e, "POST /productos", "Error interno al crear el producto.");
  }
});

// OBTENER 1 producto
router.get("/productos/:id", async (req, res) => {
  const id = Number(req.params.id);
  if (!(Number.isInteger(id) && id > 0)) {
    return res.status(400).json({ error: "id inválido" });
  }

  try {
    const p = await prisma.producto.findUnique({
      where: { id },
    });
    if (!p) return res.status(404).json({ error: "no existe" });
    res.json(p);
  } catch (e) {
    responderError(res, e, "GET /productos/:id");
  }
});

// EDITAR producto (modelo nuevo con categoriaId / proveedorId / imagenUrl)
router.put("/productos/:id", async (req, res) => {
  const id = Number(req.params.id);
  if (!(Number.isInteger(id) && id > 0)) {
    return res.status(400).json({ error: "id inválido" });
  }

  const b = req.body || {};

  const data = {};

  if (b.sku != null) {
    const sku = String(b.sku).trim();
    if (!sku) {
      return res.status(400).json({ error: "sku no puede estar vacío" });
    }
    data.sku = sku;
  }

  if (b.nombre != null) {
    const nombre = String(b.nombre).trim();
    if (!nombre) {
      return res
        .status(400)
        .json({ error: "El nombre del producto es obligatorio." });
    }
    data.nombre = nombre;
  }

  if (b.descripcion !== undefined) {
    const d = b.descripcion;
    data.descripcion =
      d == null || String(d).trim() === "" ? null : String(d).trim();
  }

  if (b.ubicacion !== undefined) {
    const u = b.ubicacion;
    data.ubicacion =
      u == null || String(u).trim() === "" ? null : String(u).trim();
  }

  if (b.codigoBarras !== undefined) {
    const c = b.codigoBarras;
    data.codigoBarras =
      c == null || String(c).trim() === "" ? null : String(c).trim();
  }

  if (b.imagenUrl !== undefined) {
    const img = b.imagenUrl;
    data.imagenUrl =
      img == null || String(img).trim() === "" ? null : String(img).trim();
  }

  // El stock no se pisa: un cambio se registra como ajuste (con movimiento)
  let stockNuevo;
  if (b.stock != null) {
    stockNuevo = Number(b.stock);
    if (!Number.isInteger(stockNuevo) || stockNuevo < 0) {
      return res
        .status(400)
        .json({ error: "stock debe ser un número entero mayor o igual a 0" });
    }
  }

  if (b.stockMinimo != null) {
    const sm = Number(b.stockMinimo);
    if (!Number.isInteger(sm) || sm < 0) {
      return res
        .status(400)
        .json({ error: "stockMinimo debe ser un número mayor o igual a 0" });
    }
    data.stockMinimo = sm;
  }

  // Relaciones por ID
  if (b.categoriaId != null) {
    const catId = Number(b.categoriaId);
    if (!(Number.isInteger(catId) && catId > 0)) {
      return res
        .status(400)
        .json({ error: "categoriaId debe ser numérico" });
    }
    data.categoriaId = catId;
  }

  // undefined = no tocar; null o "" = quitar la subcategoría
  if (b.subcategoriaId !== undefined) {
    if (b.subcategoriaId === "" || b.subcategoriaId === null) {
      data.subcategoriaId = null;
    } else {
      const subId = Number(b.subcategoriaId);
      if (!(Number.isInteger(subId) && subId > 0)) {
        return res
          .status(400)
          .json({ error: "subcategoriaId debe ser numérico" });
      }
      data.subcategoriaId = subId;
    }
  }

  if (b.proveedorId != null) {
    const provId = Number(b.proveedorId);
    if (!(Number.isInteger(provId) && provId > 0)) {
      return res
        .status(400)
        .json({ error: "proveedorId debe ser numérico" });
    }
    data.proveedorId = provId;
  }

  try {
    const updated = await prisma.$transaction(async (tx) => {
      // El formulario envía la categoría por código (EXT, DET, ...)
      if (data.categoriaId === undefined && b.categoriaCodigo) {
        const categoria = await tx.categoria.findUnique({
          where: { codigo: String(b.categoriaCodigo) },
        });
        if (!categoria) {
          throw new ErrorNegocio(400, `La categoría ${b.categoriaCodigo} no existe.`);
        }
        data.categoriaId = categoria.id;
      }

      // La subcategoría debe pertenecer a la categoría (nueva o actual)
      if (data.subcategoriaId) {
        const actual = await tx.producto.findUnique({ where: { id }, select: { categoriaId: true } });
        const sub = await tx.subcategoria.findUnique({ where: { id: data.subcategoriaId } });
        if (!sub || sub.categoriaId !== (data.categoriaId ?? actual?.categoriaId)) {
          throw new ErrorNegocio(400, "La subcategoría no pertenece a la categoría del producto.");
        }
      } else if (data.categoriaId !== undefined && data.subcategoriaId === undefined) {
        // Cambió la categoría sin indicar subcategoría: la anterior ya no corresponde
        const actual = await tx.producto.findUnique({
          where: { id },
          select: { categoriaId: true, subcategoriaId: true },
        });
        if (actual && actual.categoriaId !== data.categoriaId) data.subcategoriaId = null;
      }

      if (stockNuevo !== undefined) {
        await registrarAjuste(tx, {
          productoId: id,
          stockNuevo,
          motivo: "Ajuste manual al editar el producto",
          usuarioId: req.user.id,
        });
      }
      return tx.producto.update({ where: { id }, data });
    });
    res.json(updated);
  } catch (e) {
    if (e?.code === "P2002") {
      const campo = e.meta?.target?.[0] || "campo único";
      return res
        .status(409)
        .json({ error: `Ya existe un producto con ese ${campo}` });
    }
    responderError(res, e, "PUT /productos/:id", "Error al actualizar el producto.");
  }
});

// ELIMINAR producto
router.delete("/productos/:id", async (req, res) => {
  const id = parseInt(req.params.id, 10);

  try {
    // Verificar si el producto tiene registros asociados
    const [
      ingresosItems,
      stockMovimientos,
      movProyectoItems,
      devolucionesProveedorItems,
    ] = await Promise.all([
      prisma.ingresoItem.count({ where: { productoId: id } }),
      prisma.stockMovimiento.count({ where: { productoId: id } }),
      prisma.movimientoProyectoItem
        ? prisma.movimientoProyectoItem.count({ where: { productoId: id } })
        : Promise.resolve(0),
      prisma.devolucionProveedorItem
        ? prisma.devolucionProveedorItem.count({ where: { productoId: id } })
        : Promise.resolve(0),
    ]);

    const tieneReferencias =
      ingresosItems > 0 ||
      stockMovimientos > 0 ||
      movProyectoItems > 0 ||
      devolucionesProveedorItems > 0;

    if (tieneReferencias) {
      // Regla de negocio: no se permite borrar
      return res.status(409).json({
        ok: false,
        error:
          "No se puede eliminar el producto porque tiene movimientos de stock registrados (se perdería su historial).",
        message:
          "No se puede eliminar el producto porque tiene movimientos de stock registrados (se perdería su historial).",
      });
    }

    // Si no tiene hijos, se puede borrar
    await prisma.producto.delete({ where: { id } });

    return res.status(204).send();
  } catch (error) {
    console.error("[DELETE /productos/:id] Error eliminando producto:", error);

    if (error.code === "P2003") {
      return res.status(409).json({
        ok: false,
        message:
          "No se puede eliminar el producto porque está referenciado por otros registros.",
      });
    }

    return res
      .status(500)
      .json({ ok: false, message: "Error interno eliminando producto" });
  }
});


// Ajuste manual de stock (no cambia el PPP): queda registrado con su motivo
router.patch("/productos/:id", async (req, res) => {
  const id = Number(req.params.id);
  const stock = Number(req.body?.stock);
  const motivo = typeof req.body?.motivo === "string" ? req.body.motivo.trim() : "";

  if (!Number.isInteger(id) || id <= 0 || !Number.isInteger(stock) || stock < 0) {
    return res
      .status(400)
      .json({ error: "id y stock deben ser enteros, stock >= 0" });
  }
  try {
    const actualizado = await prisma.$transaction((tx) =>
      registrarAjuste(tx, {
        productoId: id,
        stockNuevo: stock,
        motivo: motivo || "Ajuste manual",
        usuarioId: req.user.id,
      })
    );
    res.json(actualizado);
  } catch (e) {
    responderError(res, e, "PATCH /productos/:id", "Error al ajustar el stock.");
  }
});

/* =========================
   Lookups por SKU / código
   ========================= */

router.get("/productos/by-sku/:sku", async (req, res) => {
  try {
    const sku = String(req.params.sku);
    const p = await prisma.producto.findUnique({ where: { sku } });
    if (!p) return res.status(404).json({ error: "no existe" });
    res.json(p);
  } catch (e) {
    responderError(res, e, "GET /productos/by-sku/:sku");
  }
});

router.get("/productos/by-codigo/:code", async (req, res) => {
  try {
    const code = String(req.params.code);
    const p = await prisma.producto.findUnique({
      where: { codigoBarras: code },
    });
    if (!p) return res.status(404).json({ error: "no existe" });
    res.json(p);
  } catch (e) {
    responderError(res, e, "GET /productos/by-codigo/:code");
  }
});

module.exports = router;
