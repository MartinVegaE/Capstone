// Escape de celdas CSV.
// Excel y LibreOffice ejecutan como fórmula un texto que empieza con = + - @ TAB o CR
// (p. ej. un proveedor llamado "=HYPERLINK(...)"): se antepone una comilla simple.
// Los números (aunque vengan como texto, p. ej. "16630.00") no se tocan.
const ES_NUMERO = /^-?\d+(\.\d+)?$/;

function neutralizarFormula(valor) {
  const s = String(valor ?? "").replace(/\r\n?/g, "\n");
  if (typeof valor === "number" || ES_NUMERO.test(s)) return s;
  return /^[=+\-@\t\n]/.test(s) ? `'${s}` : s;
}

// Celda para CSV separado por comas: comillas solo si hacen falta
function csvEscape(valor) {
  const s = neutralizarFormula(valor);
  return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

// Celda siempre entre comillas (CSV separado por punto y coma, formato Excel en español)
function celdaCsv(valor) {
  return `"${neutralizarFormula(valor).replace(/"/g, '""')}"`;
}

module.exports = { csvEscape, celdaCsv };
