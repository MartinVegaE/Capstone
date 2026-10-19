// Utilidades de conversión de datos de entrada.

function parseDate(s) {
  return s ? new Date(s) : undefined;
}

// Texto opcional recortado: "" y null quedan como null; se trunca a `max` caracteres
function textoOpcional(valor, max) {
  if (valor === undefined || valor === null) return null;
  const t = String(valor).trim();
  return t === "" ? null : t.slice(0, max);
}

// Para router.param("id", ...): rechaza ids que no sean enteros positivos con 400
function validarIdParam(_req, res, next, valor) {
  if (!/^\d{1,9}$/.test(valor) || Number(valor) <= 0) {
    return res.status(400).json({ error: "ID inválido." });
  }
  next();
}

module.exports = { parseDate, textoOpcional, validarIdParam };
