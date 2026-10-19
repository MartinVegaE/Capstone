// Proyectos (centros de costo): CRUD, salidas, retornos y su historial
const express = require("express");
const prisma = require("../db");
const { RefTipo, ProyectoMovTipo } = require("@prisma/client");
const { registrarSalida, registrarEntradaRetorno } = require("../services/stockService");
const { resolveProyecto, itemsConProductos, resolveBodegaPrincipal, saldoEnProyecto } = require("../services/operaciones");
const { ErrorNegocio, responderError } = require("../errores");
const { parseDate, textoOpcional, normalizeNullableString } = require("../lib/util");

const router = express.Router();

// =========================
// Egresos (salidas) desde bodega a proyecto
// =========================
router.post("/proyectos/salidas", async (req, res) => {
  const { proyectoId, documento, observacion, items } = req.body || {};

  try {
    const movimiento = await prisma.$transaction(async (tx) => {
      const proyecto = await resolveProyecto(tx, proyectoId, { exigirActivo: true });
      const bodega = await resolveBodegaPrincipal(tx);
      const lineas = await itemsConProductos(tx, items);

      const cabecera = await tx.movimientoProyecto.create({
        data: {
          tipo: ProyectoMovTipo.SALIDA,
          proyectoId: proyecto.id,
          bodegaId: bodega.id,
          numeroDocumento: textoOpcional(documento, 100),
          observacion: textoOpcional(observacion, 1000),
          usuarioId: req.user.id,
        },
      });

      for (const { producto, cantidad } of lineas) {
        await registrarSalida(tx, {
          productoId: producto.id,
          cantidad,
          refTipo: RefTipo.MOVIMIENTO_PROYECTO_SALIDA,
          refId: cabecera.id,
          usuarioId: req.user.id,
        });
        await tx.movimientoProyectoItem.create({
          data: {
            movimientoId: cabecera.id,
            productoId: producto.id,
            cantidad,
            costoUnitario: producto.ppp,
          },
        });
      }

      return cabecera;
    });

    return res.status(201).json({ ok: true, movimientoId: movimiento.id });
  } catch (e) {
    return responderError(res, e, "POST /proyectos/salidas", "Error al registrar la salida.");
  }
});

// RETORNOS desde proyecto: solo lo que salió al proyecto y no ha vuelto
router.post("/proyectos/retornos", async (req, res) => {
  const body = req.body || {};

  let fecha = new Date();
  if (body.fecha) {
    fecha = parseDate(body.fecha);
    if (Number.isNaN(fecha.getTime()) || fecha > new Date()) {
      return res.status(400).json({ error: "Fecha inválida." });
    }
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      const proyecto = await resolveProyecto(tx, body.proyectoId);
      const bodega = await resolveBodegaPrincipal(tx);
      const lineas = await itemsConProductos(tx, body.items);

      const saldos = await saldoEnProyecto(
        tx,
        proyecto.id,
        lineas.map((l) => l.producto.id)
      );
      for (const { producto, cantidad } of lineas) {
        const enProyecto = saldos.get(producto.id) ?? 0;
        if (cantidad > enProyecto) {
          throw new ErrorNegocio(
            409,
            enProyecto > 0
              ? `No puedes retornar ${cantidad} de ${producto.sku}: en el proyecto "${proyecto.nombre}" quedan ${enProyecto} sin retornar.`
              : `No hay unidades de ${producto.sku} pendientes de retorno en el proyecto "${proyecto.nombre}".`
          );
        }
      }

      const cabecera = await tx.movimientoProyecto.create({
        data: {
          tipo: ProyectoMovTipo.RETORNO,
          fecha,
          proyectoId: proyecto.id,
          bodegaId: bodega.id,
          numeroDocumento: textoOpcional(body.documento, 100),
          observacion: textoOpcional(body.observacion, 1000),
          usuarioId: req.user.id,
        },
      });

      for (const { producto, cantidad } of lineas) {
        await tx.movimientoProyectoItem.create({
          data: {
            movimientoId: cabecera.id,
            productoId: producto.id,
            cantidad,
            costoUnitario: producto.ppp,
          },
        });
        await registrarEntradaRetorno(tx, {
          productoId: producto.id,
          cantidad,
          refTipo: RefTipo.MOVIMIENTO_PROYECTO_RETORNO,
          refId: cabecera.id,
          usuarioId: req.user.id,
        });
      }

      return { cabecera, proyecto };
    });

    res.status(201).json({
      ok: true,
      movimientoId: result.cabecera.id,
      proyecto: { id: result.proyecto.id, nombre: result.proyecto.nombre },
    });
  } catch (e) {
    responderError(res, e, "POST /proyectos/retornos", "Error al registrar el retorno.");
  }
});

// LISTAR movimientos de proyecto (salidas y retornos)
router.get("/proyectos/movimientos", async (req, res) => {
  try {
    const {
      q = "",
      tipo = "ALL",
      page = "1",
      pageSize = "20",
    } = req.query;

    const pageNumber = Math.max(parseInt(page, 10) || 1, 1);
    const sizeNumber = Math.max(parseInt(pageSize, 10) || 20, 1);
    const skip = (pageNumber - 1) * sizeNumber;

    const where = {};

    // Filtro por tipo: SALIDA / RETORNO
    if (typeof tipo === "string" && tipo !== "ALL" && tipo.trim() !== "") {
      const t = tipo.trim().toUpperCase();
      if (t === "SALIDA" || t === "RETORNO") {
        where.tipo = t;
      }
    }

    // (opcional) filtro por documento/observación
    if (typeof q === "string" && q.trim() !== "") {
      const term = q.trim();
      where.OR = [
        { numeroDocumento: { contains: term, mode: "insensitive" } },
        { observacion: { contains: term, mode: "insensitive" } },
      ];
    }

    const [rows, total] = await Promise.all([
      prisma.movimientoProyecto.findMany({
        where,
        orderBy: { id: "desc" },
        skip,
        take: sizeNumber,
        include: {
          proyecto: {
            select: { nombre: true },
          },
          items: {
            include: {
              producto: {
                select: {
                  sku: true,
                  nombre: true,
                },
              },
            },
          },
        },
      }),
      prisma.movimientoProyecto.count({ where }),
    ]);

    const data = rows.map((m) => ({
      id: m.id,
      fecha: m.fecha.toISOString(),
      tipo: m.tipo === "SALIDA" ? "Salida" : "Retorno",
      proyecto: m.proyecto?.nombre ?? "",
      documento: m.numeroDocumento ?? "",
      observacion: m.observacion ?? "",
      items: m.items.map((it) => ({
        sku: it.producto?.sku ?? "",
        nombre: it.producto?.nombre ?? "",
        cantidad: it.cantidad,
        costoUnitario:
          it.costoUnitario != null
            ? Number.parseFloat(String(it.costoUnitario))
            : undefined,
      })),
    }));

    res.json({ data, total });
  } catch (e) {
    console.error("[GET /proyectos/movimientos] Error:", e);
    res.status(500).json({ error: e?.message || String(e) });
  }
});




router.get("/proyectos", async (req, res) => {
  try {
    const { q = "", soloActivos = "0" } = req.query;

    const where = {};

    if (typeof q === "string" && q.trim() !== "") {
      const query = q.trim();
      where.OR = [
        { nombre: { contains: query, mode: "insensitive" } },
        { codigo: { contains: query, mode: "insensitive" } },
        { descripcion: { contains: query, mode: "insensitive" } },
      ];
    }

    if (String(soloActivos) === "1") {
      where.activo = true;
    }

    const proyectos = await prisma.proyecto.findMany({
      where,
      orderBy: [
        { activo: "desc" }, // activos primero
        { nombre: "asc" },
      ],
      include: {
        _count: {
          select: { movimientos: true },
        },
      },
    });

    const data = proyectos.map((p) => ({
      id: p.id,
      nombre: p.nombre,
      codigo: p.codigo,
      descripcion: p.descripcion,
      activo: p.activo,
      creadoEn: p.creadoEn.toISOString(),
      actualizadoEn: p.actualizadoEn.toISOString(),
      movimientosCount: p._count?.movimientos ?? 0,
    }));

    res.json(data);
  } catch (e) {
    console.error("[GET /proyectos] Error:", e);
    res.status(500).json({
      error: e && e.message ? e.message : String(e),
    });
  }
});

/**
 * GET /proyectos/:id
 */
router.get("/proyectos/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res
        .status(400)
        .json({ error: "El id debe ser un número entero válido" });
    }

    const p = await prisma.proyecto.findUnique({
      where: { id },
      include: {
        _count: { select: { movimientos: true } },
      },
    });

    if (!p) {
      return res.status(404).json({ error: "Proyecto no encontrado" });
    }

    res.json({
      id: p.id,
      nombre: p.nombre,
      codigo: p.codigo,
      descripcion: p.descripcion,
      activo: p.activo,
      creadoEn: p.creadoEn.toISOString(),
      actualizadoEn: p.actualizadoEn.toISOString(),
      movimientosCount: p._count?.movimientos ?? 0,
    });
  } catch (e) {
    console.error("[GET /proyectos/:id] Error:", e);
    res.status(500).json({
      error: e && e.message ? e.message : String(e),
    });
  }
});

/**
 * POST /proyectos
 */

router.post("/proyectos", async (req, res) => {
  try {
    const { nombre, codigo, descripcion, activo } = req.body || {};

    if (!nombre || !String(nombre).trim()) {
      return res
        .status(400)
        .json({ error: "El nombre del proyecto es obligatorio" });
    }

    const creado = await prisma.proyecto.create({
      data: {
        nombre: String(nombre).trim(),
        codigo: normalizeNullableString(codigo),
        descripcion: normalizeNullableString(descripcion),
        activo: activo === undefined ? true : Boolean(activo),
      },
    });

    res.status(201).json(creado);
  } catch (e) {
    console.error("[POST /proyectos] Error:", e);

    if (e && e.code === "P2002") {
      return res.status(409).json({
        error:
          "Ya existe un proyecto con ese nombre o código. Ambos deben ser únicos.",
      });
    }

    res.status(500).json({
      error: e && e.message ? e.message : String(e),
    });
  }
});

/**
 * PUT /proyectos/:id
 */

router.put("/proyectos/:id", async (req, res) => {
  const id = Number(req.params.id);

  console.log("[PUT /proyectos/:id] params.id:", id);
  console.log("[PUT /proyectos/:id] raw body:", req.body);
  console.log("[PUT /proyectos/:id] typeof activo:", typeof req.body.activo);

  try {
    let { nombre, codigo, descripcion, activo } = req.body;

    if (!nombre || typeof nombre !== "string") {
      return res
        .status(400)
        .json({ error: "El nombre del proyecto es obligatorio" });
    }

    // Normalizar strings vacíos a null
    if (codigo === "") codigo = null;
    if (descripcion === "") descripcion = null;

    let parsedActivo;
    if (typeof activo === "boolean") {
      parsedActivo = activo;
    } else if (typeof activo === "string") {
      const v = activo.toLowerCase().trim();
      if (v === "true" || v === "1") parsedActivo = true;
      else if (v === "false" || v === "0") parsedActivo = false;
    }

    const data = {
      nombre,
      codigo,
      descripcion,
    };

    if (typeof parsedActivo === "boolean") {
      data.activo = parsedActivo;
    }

    console.log("[PUT /proyectos/:id] data que se envía a Prisma:", data);

    const proyecto = await prisma.proyecto.update({
      where: { id },
      data,
    });

    res.json(proyecto);
  } catch (err) {
    console.error("[PUT /proyectos/:id] Error:", err);
    res.status(500).json({ error: "Error actualizando proyecto" });
  }
});



/**
 * DELETE /proyectos/:id
 */
router.delete("/proyectos/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res
        .status(400)
        .json({ error: "El id debe ser un número entero válido" });
    }

    await prisma.proyecto.delete({
      where: { id },
    });

    res.status(204).send();
  } catch (e) {
    console.error("[DELETE /proyectos/:id] Error:", e);

    if (e && e.code === "P2003") {
      return res.status(409).json({
        error:
          "No se puede eliminar el proyecto porque tiene movimientos asociados.",
      });
    }

    res.status(500).json({
      error: e && e.message ? e.message : String(e),
    });
  }
});

// PATCH /proyectos/:id/activo
router.patch("/proyectos/:id/activo", async (req, res) => {
  const id = Number(req.params.id);
  const { activo } = req.body;

  if (!Number.isFinite(id)) {
    return res.status(400).json({ error: "ID inválido" });
  }
  if (typeof activo !== "boolean") {
    return res
      .status(400)
      .json({ error: "El campo 'activo' debe ser booleano" });
  }

  try {
    const proyecto = await prisma.proyecto.update({
      where: { id },
      data: { activo },
    });
    res.json(proyecto);
  } catch (err) {
    console.error("[PATCH /proyectos/:id/activo] Error:", err);
    return res
      .status(500)
      .json({ error: "Error al actualizar estado del proyecto" });
  }
});

module.exports = router;
