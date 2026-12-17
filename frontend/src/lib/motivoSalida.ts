// Recuerda por qué terminó la sesión, para explicarlo en el login.
// Vive en sessionStorage: es de esta pestaña y se borra al leerlo.
export type MotivoSalida = "inactividad" | "expirada" | "salida";

const CLAVE = "fs-motivo-salida";

// Conserva el primer motivo: si la sesión se cerró por inactividad,
// el logout que viene después no lo reemplaza por "salida".
export function marcarMotivoSalida(motivo: MotivoSalida) {
  try {
    if (!sessionStorage.getItem(CLAVE)) sessionStorage.setItem(CLAVE, motivo);
  } catch {
    // Sin almacenamiento: el login simplemente no muestra el aviso
  }
}

export function leerMotivoSalida(): MotivoSalida | null {
  try {
    const valor = sessionStorage.getItem(CLAVE);
    return valor === "inactividad" || valor === "expirada" || valor === "salida"
      ? valor
      : null;
  } catch {
    return null;
  }
}

export function borrarMotivoSalida() {
  try {
    sessionStorage.removeItem(CLAVE);
  } catch {
    // Nada que borrar
  }
}
