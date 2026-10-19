// Error de regla de negocio: su mensaje está pensado para el usuario y lleva el
// código HTTP que corresponde. Cualquier otro error se responde como 500 genérico.
class ErrorNegocio extends Error {
  constructor(status, mensaje) {
    super(mensaje);
    this.status = status;
  }
}

/**
 * Responde un error: ErrorNegocio con su mensaje y código; errores de Prisma
 * conocidos con un mensaje claro; el resto como 500 sin detalles internos.
 */
function responderError(res, e, contexto, mensaje500 = "Error interno del servidor.") {
  if (e instanceof ErrorNegocio) {
    return res.status(e.status).json({ error: e.message });
  }
  if (e?.code === "P2002") {
    return res.status(409).json({ error: "Ya existe un registro con esos datos." });
  }
  if (e?.code === "P2003") {
    return res
      .status(409)
      .json({ error: "El registro está en uso por otros datos y no se puede modificar así." });
  }
  if (e?.code === "P2025") {
    return res.status(404).json({ error: "El registro no existe." });
  }
  if (e?.code === "P2034") {
    return res
      .status(409)
      .json({ error: "Otro cambio se hizo al mismo tiempo. Intenta nuevamente." });
  }
  console.error(`[${contexto}] Error:`, e);
  return res.status(500).json({ error: mensaje500 });
}

module.exports = { ErrorNegocio, responderError };
