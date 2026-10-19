// Utilidades de validación y conversión de datos de entrada.

function parseDate(s) {
  return s ? new Date(s) : undefined;
}


function textoOpcional(valor, max) {
  if (valor === undefined || valor === null) return null;
  const t = String(valor).trim();
  return t === "" ? null : t.slice(0, max);
}

/**
 * Valida los ítems de una salida, retorno o devolución y agrupa los repetidos.
 * Cada ítem identifica el producto por productoId o por sku.
 * Devuelve [{ producto, cantidad }] con los productos ya bloqueados en la transacción.
 */

function normalizeNullableString(value) {
  if (value === undefined || value === null) return null;

  const str = String(value).trim();
  if (str === "") return null;

  return str;
}


module.exports = { parseDate, textoOpcional, normalizeNullableString };
