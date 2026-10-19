// Política de contraseñas, compartida por la API y el seed.
const MIN_LARGO = 12;
// bcrypt solo considera los primeros 72 bytes
const MAX_BYTES = 72;

/**
 * Devuelve un mensaje de error si la contraseña no cumple la política, o null si es válida.
 */
function problemaConPassword(password, email = "") {
  if (typeof password !== "string" || password.length < MIN_LARGO) {
    return `La contraseña debe tener al menos ${MIN_LARGO} caracteres.`;
  }
  if (Buffer.byteLength(password, "utf8") > MAX_BYTES) {
    return `La contraseña no puede superar los ${MAX_BYTES} bytes.`;
  }
  if (/^(.)\1+$/.test(password)) {
    return "La contraseña no puede ser un solo carácter repetido.";
  }
  const usuario = String(email).split("@")[0].toLowerCase();
  if (usuario.length >= 4 && password.toLowerCase().includes(usuario)) {
    return "La contraseña no puede contener tu nombre de usuario.";
  }
  return null;
}

module.exports = { MIN_LARGO, problemaConPassword };
