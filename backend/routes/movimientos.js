// Listado de movimientos de stock (kardex)
const express = require("express");
const prisma = require("../db");
const { responderError } = require("../errores");

const router = express.Router();

function apiToDbMovementType(apiTipo) {
  switch (apiTipo) {
    case "Ingreso":
      return "IN";
    case "Salida":
      return "OUT";
    case "Ajuste":
      return "ADJUST";
    default:
      return undefined;
  }
}

function dbToApiMovementType(dbTipo) {
  switch (dbTipo) {
    case "IN":
      return "Ingreso";
    case "OUT":
      return "Salida";
    case "ADJUST":
      return "Ajuste";
    default:
      return "Ajuste";
  }
}

function refTipoToMotivo(ref) {
  switch (ref) {
    case "INGRESO":
      return "Ingreso";
    case "MOVIMIENTO_PROYECTO_SALIDA":
      return "Salida a proyecto";
    case "MOVIMIENTO_PROYECTO_RETORNO":
      return "Retorno desde proyecto";
    case "DEVOLUCION_PROVEEDOR":
      return "Devolución a proveedor";
    case "AJUSTE":
      return "Ajuste manual";
    default:
      return ref || null;
  }
}


// LISTAR movimientos de stock
router.get("/movimientos", async (req, res) => {
  try {
    const {
      q = "",
      tipo = "",
      page = "1",
      pageSize = "10",
    } = req.query;

    const pageNumber = Math.max(parseInt(page, 10) || 1, 1);
    const sizeNumber = Math.min(Math.max(parseInt(pageSize, 10) || 10, 1), 200);
    const skip = (pageNumber - 1) * sizeNumber;

    const where = {};

    if (typeof tipo === "string" && tipo.trim() !== "" && tipo !== "ALL") {
      const tipoDb = apiToDbMovementType(tipo.trim());
      if (tipoDb) {
        where.tipo = tipoDb;
      }
    }

    if (typeof q === "string" && q.trim() !== "") {
      const query = q.trim();
      where.OR = [
        {
          producto: {
            sku: { contains: query, mode: "insensitive" },
          },
        },
        {
          producto: {
            nombre: { contains: query, mode: "insensitive" },
          },
        },
      ];
    }

    const [rows, total] = await Promise.all([
      prisma.stockMovimiento.findMany({
        where,
        orderBy: { id: "desc" },
        skip,
        take: sizeNumber,
        include: {
          producto: {
            select: { sku: true },
          },
          usuario: { select: { email: true } },
        },
      }),
      prisma.stockMovimiento.count({ where }),
    ]);

    const data = rows.map((m) => ({
      id: m.id,
      fecha: m.createdAt.toISOString(),
      tipo: dbToApiMovementType(m.tipo),
      sku: m.producto?.sku ?? "",
      cantidad: m.cantidad,
      bodega: null,
      motivo: m.motivo ?? refTipoToMotivo(m.refTipo),
      referencia: m.refId != null ? String(m.refId) : "",
      usuario: m.usuario?.email ?? null,
    }));

    res.json({ data, total });
  } catch (e) {
    responderError(res, e, "GET /movimientos", "Error al listar movimientos.");
  }
});

module.exports = router;
