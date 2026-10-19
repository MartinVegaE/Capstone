// Catálogos: bodegas, categorías y subcategorías
const express = require("express");
const prisma = require("../db");

const router = express.Router();

/* =========================
   Bodegas
   ========================= */

router.get("/bodegas", async (_req, res) => {
  try {
    const rows = await prisma.bodega.findMany({
      orderBy: { nombre: "asc" },
    });
    res.json(rows);
  } catch (e) {
    console.error("[GET /bodegas] Error:", e);
    res.status(500).json({ error: e?.message || String(e) });
  }
});

router.post("/bodegas", async (req, res) => {
  try {
    console.log("[POST /bodegas] body:", req.body);

    const rawNombre = req.body?.nombre ?? req.body?.name ?? null;
    const nombre =
      typeof rawNombre === "string" ? rawNombre.trim() : "";

    const rawCodigo =
      req.body?.codigo ??
      req.body?.code ??
      req.body?.codigoBodega ??
      null;
    const codigo =
      rawCodigo != null && String(rawCodigo).trim() !== ""
        ? String(rawCodigo).trim()
        : null;

    if (!nombre) {
      return res.status(400).json({ error: "El nombre es obligatorio." });
    }

    const created = await prisma.bodega.create({
      data: { nombre, codigo },
    });

    res.status(201).json(created);
  } catch (e) {
    if (e?.code === "P2002") {
      const campo = e.meta?.target?.[0] || "campo único";
      return res
        .status(409)
        .json({ error: `Ya existe una bodega con ese ${campo}.` });
    }
    console.error("[POST /bodegas] Error:", e);
    res.status(400).json({ error: e?.message || String(e) });
  }
});

router.put("/bodegas/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) {
      return res.status(400).json({ error: "id inválido" });
    }

    console.log(`[PUT /bodegas/${id}] body:`, req.body);

    const rawNombre = req.body?.nombre ?? req.body?.name ?? null;
    const nombre =
      typeof rawNombre === "string" ? rawNombre.trim() : "";

    const rawCodigo =
      req.body?.codigo ??
      req.body?.code ??
      req.body?.codigoBodega ??
      null;
    const codigo =
      rawCodigo != null && String(rawCodigo).trim() !== ""
        ? String(rawCodigo).trim()
        : null;

    if (!nombre) {
      return res.status(400).json({ error: "El nombre es obligatorio." });
    }

    const updated = await prisma.bodega.update({
      where: { id },
      data: { nombre, codigo },
    });

    res.json(updated);
  } catch (e) {
    if (e?.code === "P2002") {
      const campo = e.meta?.target?.[0] || "campo único";
      return res
        .status(409)
        .json({ error: `Ya existe una bodega con ese ${campo}.` });
    }
    console.error("[PUT /bodegas/:id] Error:", e);
    res.status(400).json({ error: e?.message || String(e) });
  }
});


router.get("/subcategorias", async (req, res) => {
  try {
    const { categoriaId } = req.query;

    const where = {};
    if (categoriaId !== undefined) {
      const catId = Number(categoriaId);
      if (!Number.isInteger(catId) || catId <= 0) {
        return res
          .status(400)
          .json({ error: "categoriaId debe ser un número entero válido" });
      }
      where.categoriaId = catId;
    }

    const subcategorias = await prisma.subcategoria.findMany({
      where,
      include: {
        categoria: true,
      },
      orderBy: [
        { categoriaId: "asc" },
        { nombre: "asc" },
      ],
    });

    res.json(subcategorias);
  } catch (error) {
    console.error("Error al listar subcategorías:", error);
    res.status(500).json({ error: "Error al listar subcategorías" });
  }
});

router.get("/subcategorias/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res
        .status(400)
        .json({ error: "El id debe ser un número entero válido" });
    }

    const subcategoria = await prisma.subcategoria.findUnique({
      where: { id },
      include: { categoria: true },
    });

    if (!subcategoria) {
      return res.status(404).json({ error: "Subcategoría no encontrada" });
    }

    res.json(subcategoria);
  } catch (error) {
    console.error("Error al obtener subcategoría:", error);
    res.status(500).json({ error: "Error al obtener subcategoría" });
  }
});

router.post("/subcategorias", async (req, res) => {
  try {
    const { nombre, categoriaId } = req.body;

    if (!nombre || !categoriaId) {
      return res
        .status(400)
        .json({ error: "nombre y categoriaId son obligatorios" });
    }

    const trimmedNombre = String(nombre).trim();
    const catId = Number(categoriaId);

    if (!trimmedNombre) {
      return res
        .status(400)
        .json({ error: "El nombre de la subcategoría no puede estar vacío" });
    }

    if (!Number.isInteger(catId) || catId <= 0) {
      return res
        .status(400)
        .json({ error: "categoriaId debe ser un número entero válido" });
    }

    // Verificar que la categoría exista
    const categoria = await prisma.categoria.findUnique({
      where: { id: catId },
    });
    if (!categoria) {
      return res.status(404).json({ error: "Categoría no encontrada" });
    }

    // Evitar duplicado
    const yaExiste = await prisma.subcategoria.findFirst({
      where: {
        categoriaId: catId,
        nombre: trimmedNombre,
      },
    });

    if (yaExiste) {
      return res.status(409).json({
        error:
          "Ya existe una subcategoría con ese nombre para la categoría indicada",
      });
    }

    const creada = await prisma.subcategoria.create({
      data: {
        nombre: trimmedNombre,
        categoriaId: catId,
      },
    });

    res.status(201).json(creada);
  } catch (error) {
    console.error("Error al crear subcategoría:", error);
    res.status(500).json({ error: "Error al crear subcategoría" });
  }
});

router.put("/subcategorias/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { nombre, categoriaId } = req.body;

    if (!Number.isInteger(id) || id <= 0) {
      return res
        .status(400)
        .json({ error: "El id debe ser un número entero válido" });
    }

    if (!nombre && !categoriaId) {
      return res.status(400).json({
        error: "Debes enviar al menos nombre o categoriaId para actualizar",
      });
    }

    const data = {};

    if (nombre !== undefined) {
      const trimmedNombre = String(nombre).trim();
      if (!trimmedNombre) {
        return res.status(400).json({
          error: "El nombre de la subcategoría no puede estar vacío",
        });
      }
      data.nombre = trimmedNombre;
    }

    if (categoriaId !== undefined) {
      const catId = Number(categoriaId);
      if (!Number.isInteger(catId) || catId <= 0) {
        return res
          .status(400)
          .json({ error: "categoriaId debe ser un número entero válido" });
      }

      const categoria = await prisma.categoria.findUnique({
        where: { id: catId },
      });
      if (!categoria) {
        return res.status(404).json({ error: "Categoría no encontrada" });
      }

      data.categoriaId = catId;
    }

    const actualizada = await prisma.subcategoria.update({
      where: { id },
      data,
    });

    res.json(actualizada);
  } catch (error) {
    console.error("Error al actualizar subcategoría:", error);

    if (error.code === "P2002") {
      return res.status(409).json({
        error:
          "Ya existe una subcategoría con ese nombre para la categoría indicada",
      });
    }

    res.status(500).json({ error: "Error al actualizar subcategoría" });
  }
});

router.delete("/subcategorias/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res
        .status(400)
        .json({ error: "El id debe ser un número entero válido" });
    }

    await prisma.subcategoria.delete({
      where: { id },
    });

    res.status(204).send();
  } catch (error) {
    console.error("Error al eliminar subcategoría:", error);

    if (error.code === "P2003") {
      return res.status(409).json({
        error:
          "No se puede eliminar la subcategoría porque tiene productos asociados",
      });
    }

    res.status(500).json({ error: "Error al eliminar subcategoría" });
  }
});

// LISTAR CATEGORÍAS
router.get("/categorias", async (_req, res) => {
  try {
    const list = await prisma.categoria.findMany({
      orderBy: [{ codigo: "asc" }], // EXT, DET, ACF, FUN
    });
    res.json(list);
  } catch (error) {
    console.error("Error al listar categorías:", error);
    res.status(500).json({ error: "Error al listar categorías" });
  }
});

module.exports = router;
