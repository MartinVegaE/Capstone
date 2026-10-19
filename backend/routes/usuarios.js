// Usuarios (solo ADMIN: la restricción se aplica en app.js)
const express = require("express");
const prisma = require("../db");
const bcrypt = require("bcryptjs");
const { ErrorNegocio, responderError } = require("../errores");
const { ROLES } = require("../auth");
const { problemaConPassword } = require("../passwords");

const { validarIdParam } = require("../lib/util");

const router = express.Router();
router.param("id", validarIdParam);

// =======================
// USUARIOS (CRUD simple)
// =======================

// Listar usuarios
router.get("/usuarios", async (_req, res) => {
  try {
    const list = await prisma.user.findMany({
      orderBy: { id: "asc" },
      include: {
        worker: {
          select: {
            id: true,
            fullName: true,
            rut: true,
          },
        },
      },
    });

    res.json(
      list.map((u) => ({
        id: u.id,
        email: u.email,
        role: u.role,
        isActive: u.isActive,
        createdAt: u.createdAt,
        updatedAt: u.updatedAt,
        worker: u.worker,
      }))
    );
  } catch (e) {
    console.error("[GET /usuarios] Error:", e);
    res
      .status(500)
      .json({ error: "Error al listar usuarios" });
  }
});

const INCLUDE_WORKER = {
  worker: { select: { id: true, fullName: true, rut: true } },
};
const EMAIL_VALIDO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function usuarioRespuesta(u) {
  return {
    id: u.id,
    email: u.email,
    role: u.role,
    isActive: u.isActive,
    createdAt: u.createdAt,
    updatedAt: u.updatedAt,
    worker: u.worker,
  };
}

function responderErrorUsuarios(res, e, contexto, mensaje500) {
  if (e?.code === "P2002") {
    return res.status(409).json({ error: "Ya existe un usuario con ese email." });
  }
  if (e?.code === "P2003") {
    return res.status(409).json({
      error:
        "El usuario tiene movimientos registrados y no se puede eliminar: desactívalo para conservar la trazabilidad.",
    });
  }
  return responderError(res, e, contexto, mensaje500);
}

// Impide dejar el sistema sin administradores activos
async function asegurarOtroAdminActivo(tx, idExcluido) {
  const otros = await tx.user.count({
    where: { role: "ADMIN", isActive: true, id: { not: idExcluido } },
  });
  if (otros === 0) {
    throw new ErrorNegocio(409, "Debe quedar al menos un administrador activo.");
  }
}

// Crear usuario
router.post("/usuarios", async (req, res) => {
  try {
    const { email, role, isActive = true, password } = req.body || {};
    const emailNorm =
      typeof email === "string" ? email.trim().toLowerCase() : "";

    if (!EMAIL_VALIDO.test(emailNorm)) {
      return res.status(400).json({ error: "Email inválido." });
    }
    if (!ROLES.includes(role)) {
      return res
        .status(400)
        .json({ error: `Rol inválido. Valores permitidos: ${ROLES.join(", ")}.` });
    }
    if (typeof isActive !== "boolean") {
      return res.status(400).json({ error: "isActive debe ser booleano." });
    }
    const problema = problemaConPassword(password, emailNorm);
    if (problema) {
      return res.status(400).json({ error: problema });
    }

    const user = await prisma.user.create({
      data: {
        email: emailNorm,
        role,
        isActive,
        passwordHash: await bcrypt.hash(password, 10),
      },
      include: INCLUDE_WORKER,
    });

    res.status(201).json(usuarioRespuesta(user));
  } catch (e) {
    responderErrorUsuarios(res, e, "POST /usuarios", "Error al crear usuario.");
  }
});

// Actualizar usuario (email/rol/estado y, opcionalmente, contraseña)
router.put("/usuarios/:id", async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: "ID inválido." });
  }

  try {
    const { email, role, isActive, password } = req.body || {};
    const data = {};

    if (email !== undefined) {
      const emailNorm = String(email).trim().toLowerCase();
      if (!EMAIL_VALIDO.test(emailNorm)) {
        return res.status(400).json({ error: "Email inválido." });
      }
      data.email = emailNorm;
    }
    if (role !== undefined) {
      if (!ROLES.includes(role)) {
        return res
          .status(400)
          .json({ error: `Rol inválido. Valores permitidos: ${ROLES.join(", ")}.` });
      }
      data.role = role;
    }
    if (isActive !== undefined) {
      if (typeof isActive !== "boolean") {
        return res.status(400).json({ error: "isActive debe ser booleano." });
      }
      data.isActive = isActive;
    }
    const cambiaPassword =
      password !== undefined && password !== null && password !== "";

    const user = await prisma.$transaction(
      async (tx) => {
        const actual = await tx.user.findUnique({ where: { id } });
        if (!actual) throw new ErrorNegocio(404, "Usuario no encontrado.");

        const cambiaRol = data.role !== undefined && data.role !== actual.role;
        const cambiaEstado =
          data.isActive !== undefined && data.isActive !== actual.isActive;
        const cambiaEmail = data.email !== undefined && data.email !== actual.email;

        if (actual.id === req.user.id) {
          if (cambiaRol || data.isActive === false) {
            throw new ErrorNegocio(
              409,
              "No puedes cambiar tu propio rol ni desactivar tu propia cuenta."
            );
          }
          // Tomar una sesión abierta no debe bastar para quedarse con la cuenta
          if (cambiaPassword || cambiaEmail) {
            throw new ErrorNegocio(
              409,
              "Para cambiar tu propia contraseña usa \"Cambiar contraseña\" (pide la actual). Tu email debe cambiarlo otro administrador."
            );
          }
        }

        if (cambiaPassword) {
          const problema = problemaConPassword(password, data.email ?? actual.email);
          if (problema) throw new ErrorNegocio(400, problema);
          data.passwordHash = await bcrypt.hash(password, 10);
        }
        if (
          actual.role === "ADMIN" &&
          actual.isActive &&
          (cambiaRol || data.isActive === false)
        ) {
          await asegurarOtroAdminActivo(tx, id);
        }

        // Cambiar credenciales cierra las sesiones abiertas de ese usuario
        const invalidarSesiones = Boolean(data.passwordHash) || cambiaRol || cambiaEstado;

        return tx.user.update({
          where: { id },
          data: invalidarSesiones
            ? { ...data, tokenVersion: { increment: 1 } }
            : data,
          include: INCLUDE_WORKER,
        });
      },
      { isolationLevel: "Serializable" }
    );

    res.json(usuarioRespuesta(user));
  } catch (e) {
    responderErrorUsuarios(res, e, "PUT /usuarios/:id", "Error al actualizar usuario.");
  }
});

// Eliminar usuario
router.delete("/usuarios/:id", async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: "ID inválido." });
  }
  if (id === req.user.id) {
    return res.status(409).json({ error: "No puedes eliminar tu propia cuenta." });
  }

  try {
    await prisma.$transaction(
      async (tx) => {
        const actual = await tx.user.findUnique({ where: { id } });
        if (!actual) throw new ErrorNegocio(404, "Usuario no encontrado.");
        if (actual.role === "ADMIN" && actual.isActive) {
          await asegurarOtroAdminActivo(tx, id);
        }
        await tx.user.delete({ where: { id } });
      },
      { isolationLevel: "Serializable" }
    );
    res.status(204).send();
  } catch (e) {
    responderErrorUsuarios(res, e, "DELETE /usuarios/:id", "Error al eliminar usuario.");
  }
});

module.exports = router;
