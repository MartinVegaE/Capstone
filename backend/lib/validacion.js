// Validación de datos de entrada con zod. `validar` lanza ErrorNegocio(400) con el
// primer problema encontrado, en un mensaje pensado para el usuario.
const { z } = require("zod");
const { ErrorNegocio } = require("../errores");

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// "" y null quedan como null; el resto se recorta y se limita en largo
function limpiar(valor) {
  if (valor === undefined) return undefined;
  if (valor === null) return null;
  const t = String(valor).trim();
  return t === "" ? null : t;
}

const textoOpcional = (max, campo) =>
  z.preprocess(
    limpiar,
    z.string().max(max, `${campo} admite como máximo ${max} caracteres.`).nullable().optional()
  );

const textoObligatorio = (max, mensaje) =>
  z.preprocess(
    limpiar,
    z.string({ error: mensaje }).min(1, mensaje).max(max, `Máximo ${max} caracteres.`)
  );

const emailOpcional = textoOpcional(200, "El email").refine(
  (v) => v == null || EMAIL.test(v),
  "Email inválido."
);

// Acepta true/false y también "true"/"false" (formularios)
const booleano = z.preprocess(
  (v) => (v === "true" ? true : v === "false" ? false : v),
  z.boolean({ error: "Debe ser verdadero o falso." })
);

function validar(esquema, datos) {
  const r = esquema.safeParse(datos ?? {});
  if (!r.success) {
    throw new ErrorNegocio(400, r.error.issues[0]?.message ?? "Datos inválidos.");
  }
  return r.data;
}

module.exports = { z, validar, textoOpcional, textoObligatorio, emailOpcional, booleano };
