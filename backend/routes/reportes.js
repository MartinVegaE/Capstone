// Reportes CSV (PPP, inventario, centros de costo)
const express = require("express");
const prisma = require("../db");
const { csvEscape, celdaCsv } = require("../lib/csv");

const router = express.Router();

/* =========================
   Reportes PPP
   ========================= */

router.get("/reportes/ppp.csv", async (_req, res) => {
  function formatFecha(d) {
    const pad = (n) => String(n).padStart(2, "0");
    const dia = pad(d.getDate());
    const mes = pad(d.getMonth() + 1);
    const anio = d.getFullYear();
    const horas = pad(d.getHours());
    const mins = pad(d.getMinutes());
    return `${dia}-${mes}-${anio} ${horas}:${mins}`;
  }

  try {
    const ahora = new Date();

    const productos = await prisma.producto.findMany({
      orderBy: { sku: "asc" },
      include: {
        categoria: { select: { nombre: true, codigo: true } },
        subcategoria: { select: { nombre: true } },
        proveedor: { select: { nombre: true } },
      },
    });

    const rows = productos.map((p) => {
      const pppNumber = p.ppp ? Number(p.ppp) : 0;
      const total = p.stock * pppNumber;

      return {
        fechaReporte: formatFecha(ahora),
        sku: p.sku,
        nombre: p.nombre,
        categoria: p.categoria?.nombre ?? "",
        subcategoria: p.subcategoria?.nombre ?? "",
        proveedor: p.proveedor?.nombre ?? "",
        stockActual: p.stock,
        stockMinimo: p.stockMinimo,
        ppp: pppNumber.toFixed(2),
        valorTotal: Math.round(total),
      };
    });

    const columnas = [
      ["Fecha reporte", "fechaReporte"],
      ["SKU", "sku"],
      ["Nombre producto", "nombre"],
      ["Categoría", "categoria"],
      ["Subcategoría", "subcategoria"],
      ["Proveedor", "proveedor"],
      ["Stock actual", "stockActual"],
      ["Stock mínimo", "stockMinimo"],
      ["PPP (CLP)", "ppp"],
      ["Valor total stock (CLP)", "valorTotal"],
    ];

    const csvLines = [
      columnas.map(([titulo]) => celdaCsv(titulo)).join(";"),
      ...rows.map((r) => columnas.map(([, clave]) => celdaCsv(r[clave])).join(";")),
    ];

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      "attachment; filename=ppp_actual.csv"
    );
    res.send(csvLines.join("\n"));
  } catch (error) {
    console.error("Error generando CSV de PPP actual:", error);
    res
      .status(500)
      .json({ error: "Error generando CSV de PPP actual" });
  }
});

// ============================
// Reporte PPP histórico (CSV)
// ============================
router.get("/reportes/ppp_historico.csv", async (_req, res) => {
  function formatFecha(d) {
    const pad = (n) => String(n).padStart(2, "0");
    const dia = pad(d.getDate());
    const mes = pad(d.getMonth() + 1);
    const anio = d.getFullYear();
    const horas = pad(d.getHours());
    const mins = pad(d.getMinutes());
    return `${dia}-${mes}-${anio} ${horas}:${mins}`;
  }

  const escapeCsv = celdaCsv;

  try {
    const movimientos = await prisma.stockMovimiento.findMany({
      orderBy: [
        { createdAt: "asc" },
        { id: "asc" },
      ],
      include: {
        producto: {
          select: {
            sku: true,
            nombre: true,
          },
        },
        usuario: { select: { email: true } },
      },
    });

    const ahora = new Date();

    // -----------------------------
    // Construir detalle + resumen
    // -----------------------------
    const detalle = [];
    const resumenPorProducto = {};

    for (const m of movimientos) {
      const sku = m.producto?.sku ?? "";
      const nombreProd = m.producto?.nombre ?? "";

      const tipo = m.tipo;
      const refTipo = m.refTipo;
      const refId = m.refId ?? "";

      const cantidad = m.cantidad;
      const costoUnitario = m.costoUnitario
        ? Number(m.costoUnitario)
        : 0;
      const pppAntes = m.pppAntes ? Number(m.pppAntes) : 0;
      const pppDespues = m.pppDespues ? Number(m.pppDespues) : 0;

      // Valor del movimiento
      const valorMovimiento = cantidad * costoUnitario;

      detalle.push({
        fecha: m.createdAt,
        sku,
        nombreProd,
        tipo,
        cantidad,
        costoUnitario,
        pppAntes,
        pppDespues,
        valorMovimiento,
        refTipo,
        refId,
        motivo: m.motivo ?? "",
        usuario: m.usuario?.email ?? "",
      });

      const key = sku || String(m.productoId);
      if (!resumenPorProducto[key]) {
        resumenPorProducto[key] = {
          sku,
          nombreProd,
          movimientos: 0,
          cantidadTotal: 0,
          valorTotal: 0,
        };
      }
      resumenPorProducto[key].movimientos += 1;
      resumenPorProducto[key].cantidadTotal += cantidad;
      resumenPorProducto[key].valorTotal += valorMovimiento;
    }

    // -----------------------------
    // Resumen por producto
    // -----------------------------
    const resumenRows = Object.values(resumenPorProducto).sort((a, b) =>
      (a.sku || "").localeCompare(b.sku || "")
    );

    const lines = [];

    // Metadatos
    lines.push(
      ["Histórico PPP de stock", "Fire Prevention", ""]
        .map(escapeCsv)
        .join(";")
    );
    lines.push(
      ["Fecha reporte", formatFecha(ahora), ""]
        .map(escapeCsv)
        .join(";")
    );
    lines.push("");

    // RESUMEN POR PRODUCTO
    lines.push(escapeCsv("RESUMEN POR PRODUCTO"));
    const resumenHeaders = [
      "SKU",
      "Nombre producto",
      "N° movimientos",
      "Cantidad total movida (unid.)",
      "Valor total movimientos (CLP)",
    ];
    lines.push(resumenHeaders.map(escapeCsv).join(";"));

    for (const r of resumenRows) {
      lines.push(
        [
          r.sku,
          r.nombreProd,
          r.movimientos,
          r.cantidadTotal,
          Math.round(r.valorTotal),
        ].map(escapeCsv).join(";")
      );
    }

    lines.push("");

    // DETALLE MOVIMIENTOS PPP
    lines.push(escapeCsv("DETALLE MOVIMIENTOS PPP"));
    const detalleHeaders = [
      "Fecha movimiento",
      "SKU",
      "Nombre producto",
      "Tipo movimiento",
      "Cantidad",
      "Costo unitario (CLP)",
      "PPP antes (CLP)",
      "PPP después (CLP)",
      "Valor movimiento (CLP)",
      "Ref tipo",
      "Ref ID",
      "Motivo",
      "Usuario",
    ];
    lines.push(detalleHeaders.map(escapeCsv).join(";"));

    for (const d of detalle) {
      lines.push(
        [
          formatFecha(d.fecha),
          d.sku,
          d.nombreProd,
          d.tipo,
          d.cantidad,
          d.costoUnitario.toFixed(2),
          d.pppAntes.toFixed(2),
          d.pppDespues.toFixed(2),
          Math.round(d.valorMovimiento),
          d.refTipo,
          d.refId ?? "",
          d.motivo,
          d.usuario,
        ].map(escapeCsv).join(";")
      );
    }

    // Enviar CSV
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      "attachment; filename=ppp_historico_contable.csv"
    );
    res.send(lines.join("\n"));
  } catch (error) {
    console.error("Error generando CSV de PPP histórico:", error);
    res
      .status(500)
      .json({ error: "Error generando CSV de PPP histórico" });
  }
});

/* =========================
   Reportes CSV - Inventario general
   ========================= */

router.get("/reportes/inventario.csv", async (_req, res) => {
  try {
    const productos = await prisma.producto.findMany({
      orderBy: [
        { categoriaId: "asc" },
        { nombre: "asc" },
      ],
      include: {
        categoria: {
          select: { codigo: true, nombre: true },
        },
        subcategoria: {
          select: { nombre: true },
        },
        proveedor: {
          select: { nombre: true, rut: true },
        },
      },
    });

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    const ts = new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="inventario_${ts}.csv"`
    );

    const header =
      [
        "sku",
        "nombre",
        "descripcion",
        "categoria",
        "subcategoria",
        "proveedor",
        "stock",
        "stock_minimo",
        "ppp",
        "stock_valorizado",
        "actualizado_en",
      ].join(",") + "\n";

    const body = productos
      .map((p) => {
        const categoria = p.categoria
          ? `${p.categoria.codigo ?? ""} ${p.categoria.nombre ?? ""}`.trim()
          : "";
        const subcat = p.subcategoria?.nombre ?? "";
        const proveedor = p.proveedor?.nombre ?? "";

        const stock = p.stock ?? 0;
        const stockMin = p.stockMinimo ?? 0;
        const pppNum =
          p.ppp == null
            ? 0
            : Number.parseFloat(String(p.ppp)) || 0;
        const stockVal = (stock * pppNum).toFixed(2);

        return [
          csvEscape(p.sku ?? ""),
          csvEscape(p.nombre ?? ""),
          csvEscape(p.descripcion ?? ""),
          csvEscape(categoria),
          csvEscape(subcat),
          csvEscape(proveedor),
          stock,
          stockMin,
          pppNum.toFixed(2),
          stockVal,
          p.actualizadoEn?.toISOString?.() ?? "",
        ].join(",");
      })
      .join("\n");

    res.send(header + body);
  } catch (e) {
    console.error("[GET /reportes/inventario.csv] Error:", e?.message || e);
    res.status(500).json({ error: e?.message || String(e) });
  }
});

/* =========================
   Reportes CSV - Centros de costo / Proyectos
   ========================= */

router.get("/reportes/centros_costo.csv", async (_req, res) => {
  try {
    const proyectos = await prisma.proyecto.findMany({
      orderBy: [
        { activo: "desc" },
        { nombre: "asc" },
      ],
      include: {
        _count: { select: { movimientos: true } },
      },
    });

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    const ts = new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="centros_costo_${ts}.csv"`
    );

    const header =
      [
        "id",
        "codigo",
        "nombre",
        "descripcion",
        "estado",
        "creado_en",
        "actualizado_en",
        "total_movimientos",
      ].join(",") + "\n";

    const body = proyectos
      .map((p) =>
        [
          p.id,
          csvEscape(p.codigo ?? ""),
          csvEscape(p.nombre ?? ""),
          csvEscape(p.descripcion ?? ""),
          p.activo ? "ACTIVO" : "INACTIVO",
          p.creadoEn.toISOString(),
          p.actualizadoEn.toISOString(),
          p._count?.movimientos ?? 0,
        ].join(",")
      )
      .join("\n");

    res.send(header + body);
  } catch (e) {
    console.error("[GET /reportes/centros_costo.csv] Error:", e?.message || e);
    res.status(500).json({ error: e?.message || String(e) });
  }
});

module.exports = router;
