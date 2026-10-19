// Proveedores
const express = require("express");
const prisma = require("../db");

const router = express.Router();

/* =========================
   Proveedores
   ========================= */

router.get("/proveedores", async (req, res) => {
  try {
    const { incluirInactivos = "0", q = "" } = req.query;

    const where = {};

    // Solo activos por defecto
    if (!(incluirInactivos === "1" || incluirInactivos === "true")) {
      where.activo = true;
    }

    // Búsqueda por nombre / RUT
    if (typeof q === "string" && q.trim() !== "") {
      const query = q.trim();
      where.OR = [
        { nombre: { contains: query, mode: "insensitive" } },
        { rut: { contains: query, mode: "insensitive" } },
      ];
    }

    const rows = await prisma.proveedor.findMany({
      where,
      orderBy: { nombre: "asc" },
      select: {
        id: true,
        nombre: true,
        rut: true,
        email: true,
        telefono: true,
        activo: true,
      },
    });

    res.json(rows);
  } catch (e) {
    console.error("[GET /proveedores] Error:", e);
    res.status(500).json({ error: e?.message || String(e) });
  }
});


// Obtener 1 proveedor por id
router.get("/proveedores/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) {
      return res.status(400).json({ error: "id inválido" });
    }

    const prov = await prisma.proveedor.findUnique({ where: { id } });
    if (!prov) return res.status(404).json({ error: "no existe" });

    res.json(prov);
  } catch (e) {
    console.error("[GET /proveedores/:id] Error:", e);
    res.status(400).json({ error: e?.message || String(e) });
  }
});

// Crear proveedor
router.post("/proveedores", async (req, res) => {
  try {
    const b = req.body || {};
    console.log("[POST /proveedores] body:", b);

    const nombre =
      typeof b.nombre === "string"
        ? b.nombre.trim()
        : typeof b.name === "string"
          ? b.name.trim()
          : "";

    if (!nombre) {
      return res
        .status(400)
        .json({ error: "El nombre del proveedor es obligatorio." });
    }

    const data = {
      nombre,
      rut: b.rut ? String(b.rut).trim() || null : null,
      email: b.email ? String(b.email).trim() || null : null,
      telefono: b.telefono ? String(b.telefono).trim() || null : null,
      direccion: b.direccion ? String(b.direccion).trim() || null : null,
      activo:
        typeof b.activo === "boolean"
          ? b.activo
          : b.activo === "false"
            ? false
            : true,
    };

    const created = await prisma.proveedor.create({ data });
    res.status(201).json(created);
  } catch (e) {
    if (e?.code === "P2002") {
      // rut único
      const campo = e.meta?.target?.[0] || "campo único";
      return res
        .status(409)
        .json({ error: `Ya existe un proveedor con ese ${campo}.` });
    }
    console.error("[POST /proveedores] Error:", e);
    res.status(400).json({ error: e?.message || String(e) });
  }
});

// Editar proveedor
router.put("/proveedores/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) {
      return res.status(400).json({ error: "id inválido" });
    }

    const b = req.body || {};
    console.log(`[PUT /proveedores/${id}] body:`, b);

    const data = {};

    if (b.nombre != null || b.name != null) {
      const nombre =
        typeof b.nombre === "string"
          ? b.nombre.trim()
          : typeof b.name === "string"
            ? b.name.trim()
            : "";
      if (!nombre) {
        return res
          .status(400)
          .json({ error: "El nombre del proveedor es obligatorio." });
      }
      data.nombre = nombre;
    }

    if (b.rut !== undefined) {
      data.rut =
        b.rut === null || b.rut === ""
          ? null
          : String(b.rut).trim();
    }
    if (b.email !== undefined) {
      data.email =
        b.email === null || b.email === ""
          ? null
          : String(b.email).trim();
    }
    if (b.telefono !== undefined) {
      data.telefono =
        b.telefono === null || b.telefono === ""
          ? null
          : String(b.telefono).trim();
    }
    if (b.direccion !== undefined) {
      data.direccion =
        b.direccion === null || b.direccion === ""
          ? null
          : String(b.direccion).trim();
    }
    if (b.activo !== undefined) {
      data.activo =
        typeof b.activo === "boolean"
          ? b.activo
          : b.activo === "false"
            ? false
            : true;
    }

    const updated = await prisma.proveedor.update({
      where: { id },
      data,
    });

    res.json(updated);
  } catch (e) {
    if (e?.code === "P2002") {
      const campo = e.meta?.target?.[0] || "campo único";
      return res
        .status(409)
        .json({ error: `Ya existe un proveedor con ese ${campo}.` });
    }
    console.error("[PUT /proveedores/:id] Error:", e);
    res.status(400).json({ error: e?.message || String(e) });
  }
});

// "Eliminar" proveedor
router.delete("/proveedores/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) {
      return res.status(400).json({ error: "id inválido" });
    }

    const updated = await prisma.proveedor.update({
      where: { id },
      data: { activo: false },
    });

    res.json(updated);
  } catch (e) {
    console.error("[DELETE /proveedores/:id] Error:", e);
    res.status(400).json({ error: e?.message || String(e) });
  }
});

module.exports = router;
