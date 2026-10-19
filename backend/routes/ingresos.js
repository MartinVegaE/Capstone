// Ingresos de compra
const express = require("express");
const prisma = require("../db");
const { crearIngreso } = require("../services/ingresoService");
const { responderError } = require("../errores");
const { parseDate, textoOpcional, validarIdParam } = require("../lib/util");

const router = express.Router();
router.param("id", validarIdParam);

/* =========================
   Ingresos
   ========================= */

// LISTAR ingresos
router.get("/ingresos", async (req, res) => {
  try {
    const { q = "", page = "1", pageSize = "10" } = req.query;

    const pageNumber = Math.max(parseInt(page, 10) || 1, 1);
    const sizeNumber = Math.min(Math.max(parseInt(pageSize, 10) || 10, 1), 200);
    const skip = (pageNumber - 1) * sizeNumber;

    const where = {};

    // Filtro por texto (proveedor.nombre, numeroDocumento, observacion)
    if (typeof q === "string" && q.trim() !== "") {
      const query = q.trim();

      where.OR = [
        // nombre del proveedor
        {
          proveedor: {
            is: {
              nombre: {
                contains: query,
                mode: "insensitive",
              },
            },
          },
        },
        // número de documento
        {
          numeroDocumento: {
            contains: query,
            mode: "insensitive",
          },
        },
        // observación
        {
          observacion: {
            contains: query,
            mode: "insensitive",
          },
        },
      ];
    }

    const [ingresos, total] = await Promise.all([
      prisma.ingreso.findMany({
        where,
        orderBy: { id: "desc" },
        skip,
        take: sizeNumber,
        include: {
          proveedor: true,
          usuario: { select: { email: true } },
          items: {
            include: {
              producto: {
                select: { sku: true },
              },
            },
          },
        },
      }),
      prisma.ingreso.count({ where }),
    ]);

    const data = ingresos.map((ing) => ({
      id: ing.id,
      proveedor: ing.proveedor ? ing.proveedor.nombre : "",
      tipoDocumento: ing.tipoDocumento,
      numeroDocumento: ing.numeroDocumento,
      observacion: ing.observacion ?? "",
      fecha: ing.fecha.toISOString(),
      estado: "Confirmado",
      usuario: ing.usuario?.email ?? null,

      items: ing.items.map((it) => ({
        sku: it.producto?.sku ?? "",
        cantidad: it.cantidad,
        costo:
          it.costoUnitario != null
            ? Number.parseFloat(String(it.costoUnitario))
            : undefined,
      })),
    }));

    res.json({ data, total });
  } catch (e) {
    responderError(res, e, "GET /ingresos", "Error al listar ingresos.");
  }
});

// Solo se corrigen datos de la cabecera; cantidades y costos no (afectan stock y PPP)
router.put("/ingresos/:id", async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: "id inválido." });
  }

  const b = req.body || {};
  const data = {};

  const numero = b.numeroDocumento ?? b.documento;
  if (numero !== undefined) {
    data.numeroDocumento = textoOpcional(numero, 100) ?? "SIN_NUMERO";
  }
  if (b.observacion !== undefined) {
    data.observacion = textoOpcional(b.observacion, 1000);
  }
  if (b.fecha !== undefined) {
    const fecha = parseDate(b.fecha);
    if (!fecha || Number.isNaN(fecha.getTime())) {
      return res.status(400).json({ error: "Fecha inválida." });
    }
    data.fecha = fecha;
  }

  try {
    const updated = await prisma.ingreso.update({ where: { id }, data });
    res.json(updated);
  } catch (e) {
    responderError(res, e, "PUT /ingresos/:id", "Error al actualizar el ingreso.");
  }
});

// CREAR ingreso usando servicio (PPP, stock, etc.)
router.post("/ingresos", async (req, res) => {
  try {
    const result = await crearIngreso(req.body, req.user.id);
    res.status(201).json({
      ok: true,
      ingresoId: result.ingreso.id,
    });
  } catch (e) {
    responderError(res, e, "POST /ingresos", "Error al registrar el ingreso.");
  }
});

module.exports = router;
