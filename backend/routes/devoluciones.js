// Devoluciones a proveedor
const express = require("express");
const prisma = require("../db");
const { RefTipo, TipoDocumento } = require("@prisma/client");
const { registrarSalida } = require("../services/stockService");
const { itemsConProductos, resolveBodegaPrincipal, resolveProveedor } = require("../services/operaciones");
const { responderError } = require("../errores");
const { parseDate, textoOpcional } = require("../lib/util");

const router = express.Router();

/* =========================
   Devoluciones a proveedor
   ========================= */

router.post("/devoluciones/proveedor", async (req, res) => {
  const body = req.body || {};

  // El formulario envía "NC"; cualquier valor que no sea del enum queda como nota de crédito
  const tipoDocumento = Object.values(TipoDocumento).includes(body.tipoDocumento)
    ? body.tipoDocumento
    : TipoDocumento.NOTA_CREDITO;

  let fecha = new Date();
  if (body.fecha) {
    fecha = parseDate(body.fecha);
    if (Number.isNaN(fecha.getTime()) || fecha > new Date()) {
      return res.status(400).json({ error: "Fecha inválida." });
    }
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      const proveedor = await resolveProveedor(tx, body);
      const bodega = await resolveBodegaPrincipal(tx);
      const lineas = await itemsConProductos(tx, body.items);

      const cabecera = await tx.devolucionProveedor.create({
        data: {
          proveedorId: proveedor.id,
          bodegaId: bodega.id,
          fecha,
          tipoDocumento,
          numeroDocumento: textoOpcional(body.numeroDocumento, 100) ?? "SIN_NUMERO",
          observacion: textoOpcional(body.observacion, 1000),
          usuarioId: req.user.id,
        },
      });

      for (const { producto, cantidad } of lineas) {
        await registrarSalida(tx, {
          productoId: producto.id,
          cantidad,
          refTipo: RefTipo.DEVOLUCION_PROVEEDOR,
          refId: cabecera.id,
          usuarioId: req.user.id,
        });
        await tx.devolucionProveedorItem.create({
          data: {
            devolucionId: cabecera.id,
            productoId: producto.id,
            cantidad,
            costoUnitario: producto.ppp,
          },
        });
      }

      return { cabecera, proveedor, bodega };
    });

    return res.status(201).json({
      ok: true,
      devolucionId: result.cabecera.id,
      proveedor: { id: result.proveedor.id, nombre: result.proveedor.nombre },
      bodega: { id: result.bodega.id, nombre: result.bodega.nombre },
    });
  } catch (e) {
    return responderError(res, e, "POST /devoluciones/proveedor", "Error al registrar la devolución.");
  }
});

/* =========================
   Devoluciones a proveedor - LISTAR
   ========================= */

router.get("/devoluciones/proveedor", async (req, res) => {
  try {
    const {
      q = "",
      proveedorId,
      fechaDesde,
      fechaHasta,
      page = "1",
      pageSize = "10",
    } = req.query;

    const pageNumber = Math.max(parseInt(String(page), 10) || 1, 1);
    const sizeNumber = Math.max(parseInt(String(pageSize), 10) || 10, 1);
    const skip = (pageNumber - 1) * sizeNumber;

    const where = {};

    // Filtro por proveedorId
    if (proveedorId != null && proveedorId !== "") {
      const pid = Number(proveedorId);
      if (Number.isFinite(pid)) {
        where.proveedorId = pid;
      }
    }

    // Filtro por proveedor, rut, doc, observación
    if (typeof q === "string" && q.trim() !== "") {
      const query = q.trim();
      where.OR = [
        { numeroDocumento: { contains: query, mode: "insensitive" } },
        { observacion: { contains: query, mode: "insensitive" } },
        {
          proveedor: {
            OR: [
              { nombre: { contains: query, mode: "insensitive" } },
              { rut: { contains: query, mode: "insensitive" } },
            ],
          },
        },
      ];
    }

    // Filtro por rango de fechas
    const fechaFilter = {};
    if (typeof fechaDesde === "string" && fechaDesde.trim() !== "") {
      const d = new Date(fechaDesde);
      if (!Number.isNaN(d.getTime())) fechaFilter.gte = d;
    }
    if (typeof fechaHasta === "string" && fechaHasta.trim() !== "") {
      const d = new Date(fechaHasta);
      if (!Number.isNaN(d.getTime())) fechaFilter.lte = d;
    }
    if (Object.keys(fechaFilter).length > 0) {
      where.fecha = fechaFilter;
    }

    const [rows, total] = await Promise.all([
      prisma.devolucionProveedor.findMany({
        where,
        orderBy: { id: "desc" },
        skip,
        take: sizeNumber,
        include: {
          proveedor: true,
          bodega: true,
          items: {
            include: {
              producto: {
                select: { sku: true, nombre: true },
              },
            },
          },
        },
      }),
      prisma.devolucionProveedor.count({ where }),
    ]);

    const data = rows.map((d) => {
      let totalCantidad = 0;
      let totalValor = 0;

      const items = d.items.map((it) => {
        const cantidad = Number(it.cantidad) || 0;
        const costo = Number.parseFloat(String(it.costoUnitario)) || 0;
        totalCantidad += cantidad;
        totalValor += cantidad * costo;

        return {
          id: it.id,
          productoId: it.productoId,
          sku: it.producto?.sku ?? "",
          nombreProducto: it.producto?.nombre ?? "",
          cantidad,
          costoUnitario: costo,
        };
      });

      return {
        id: d.id,
        fecha: d.fecha.toISOString(),
        numeroDocumento: d.numeroDocumento ?? "",
        observacion: d.observacion ?? "",
        proveedor: d.proveedor
          ? {
            id: d.proveedor.id,
            nombre: d.proveedor.nombre,
            rut: d.proveedor.rut ?? "",
          }
          : null,
        bodega: d.bodega
          ? {
            id: d.bodega.id,
            nombre: d.bodega.nombre,
          }
          : null,
        totalCantidad,
        totalValor,
        items,
      };
    });

    res.json({ data, total });
  } catch (e) {
    console.error("[GET /devoluciones/proveedor] Error:", e);
    res.status(500).json({ error: e?.message || String(e) });
  }
});

/* =========================
   Devoluciones a proveedor - DETALLE
   ========================= */

router.get("/devoluciones/proveedor/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) {
      return res.status(400).json({ error: "id inválido" });
    }

    const d = await prisma.devolucionProveedor.findUnique({
      where: { id },
      include: {
        proveedor: true,
        bodega: true,
        items: {
          include: {
            producto: {
              select: { sku: true, nombre: true },
            },
          },
        },
      },
    });

    if (!d) {
      return res.status(404).json({ error: "no existe" });
    }

    let totalCantidad = 0;
    let totalValor = 0;

    const items = d.items.map((it) => {
      const cantidad = Number(it.cantidad) || 0;
      const costo = Number.parseFloat(String(it.costoUnitario)) || 0;
      totalCantidad += cantidad;
      totalValor += cantidad * costo;

      return {
        id: it.id,
        productoId: it.productoId,
        sku: it.producto?.sku ?? "",
        nombreProducto: it.producto?.nombre ?? "",
        cantidad,
        costoUnitario: costo,
      };
    });

    const result = {
      id: d.id,
      fecha: d.fecha.toISOString(),
      numeroDocumento: d.numeroDocumento ?? "",
      observacion: d.observacion ?? "",
      proveedor: d.proveedor
        ? {
          id: d.proveedor.id,
          nombre: d.proveedor.nombre,
          rut: d.proveedor.rut ?? "",
        }
        : null,
      bodega: d.bodega
        ? {
          id: d.bodega.id,
          nombre: d.bodega.nombre,
        }
        : null,
      totalCantidad,
      totalValor,
      items,
    };

    res.json(result);
  } catch (e) {
    console.error("[GET /devoluciones/proveedor/:id] Error:", e);
    res.status(500).json({ error: e?.message || String(e) });
  }
});


// Listar subcategorías

module.exports = router;
