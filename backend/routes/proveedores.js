// Proveedores
const express = require("express");
const { responderError } = require("../errores");
const prisma = require("../db");
const { validarIdParam } = require("../lib/util");
const {
  z,
  validar,
  textoObligatorio,
  textoOpcional,
  emailOpcional,
  booleano,
} = require("../lib/validacion");

const router = express.Router();
router.param("id", validarIdParam);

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
    responderError(res, e, "GET /proveedores");
  }
});


// Obtener 1 proveedor por id
router.get("/proveedores/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!(Number.isInteger(id) && id > 0)) {
      return res.status(400).json({ error: "id inválido" });
    }

    const prov = await prisma.proveedor.findUnique({ where: { id } });
    if (!prov) return res.status(404).json({ error: "no existe" });

    res.json(prov);
  } catch (e) {
    responderError(res, e, "GET /proveedores/:id");
  }
});

const camposProveedor = {
  nombre: textoObligatorio(200, "El nombre del proveedor es obligatorio."),
  rut: textoOpcional(20, "El RUT"),
  email: emailOpcional,
  telefono: textoOpcional(30, "El teléfono"),
  direccion: textoOpcional(300, "La dirección"),
  activo: booleano.optional(),
};
const esquemaCrear = z.object(camposProveedor);
const esquemaEditar = z.object(camposProveedor).partial();

// El frontend antiguo envía "name" en vez de "nombre"
function cuerpoProveedor(body) {
  const b = body || {};
  return b.nombre === undefined && b.name !== undefined ? { ...b, nombre: b.name } : b;
}

// Crear proveedor
router.post("/proveedores", async (req, res) => {
  try {
    const datos = validar(esquemaCrear, cuerpoProveedor(req.body));
    const data = { ...datos, activo: datos.activo ?? true };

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
    responderError(res, e, "POST /proveedores");
  }
});

// Editar proveedor
router.put("/proveedores/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!(Number.isInteger(id) && id > 0)) {
      return res.status(400).json({ error: "id inválido" });
    }

    const data = validar(esquemaEditar, cuerpoProveedor(req.body));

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
    responderError(res, e, "PUT /proveedores/:id");
  }
});

// "Eliminar" proveedor
router.delete("/proveedores/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!(Number.isInteger(id) && id > 0)) {
      return res.status(400).json({ error: "id inválido" });
    }

    const updated = await prisma.proveedor.update({
      where: { id },
      data: { activo: false },
    });

    res.json(updated);
  } catch (e) {
    responderError(res, e, "DELETE /proveedores/:id");
  }
});

module.exports = router;
