// Helpers comunes de salidas, retornos y devoluciones (se usan dentro de una transacción).
const { bloquearProductos } = require("../services/stockService");
const { ErrorNegocio } = require("../errores");
const { textoOpcional } = require("../lib/util");

async function resolveProyecto(tx, proyectoIdRaw, { exigirActivo = false } = {}) {
  const proyectoId = Number(proyectoIdRaw);
  if (!Number.isInteger(proyectoId) || proyectoId <= 0) {
    throw new ErrorNegocio(400, "Debes seleccionar un proyecto.");
  }
  const proyecto = await tx.proyecto.findUnique({ where: { id: proyectoId } });
  if (!proyecto) {
    throw new ErrorNegocio(404, "El proyecto seleccionado no existe.");
  }
  if (exigirActivo && !proyecto.activo) {
    throw new ErrorNegocio(409, `El proyecto "${proyecto.nombre}" está inactivo.`);
  }
  return proyecto;
}


/**
 * Valida los ítems de una salida, retorno o devolución y agrupa los repetidos.
 * Cada ítem identifica el producto por productoId o por sku.
 * Devuelve [{ producto, cantidad }] con los productos ya bloqueados en la transacción.
 */
async function itemsConProductos(tx, items) {
  if (!Array.isArray(items) || items.length === 0) {
    throw new ErrorNegocio(400, "Debes incluir al menos un ítem.");
  }
  if (items.length > 200) {
    throw new ErrorNegocio(400, "Se admiten como máximo 200 ítems.");
  }

  const porClave = new Map();
  for (const raw of items) {
    const cantidad = Number(raw?.cantidad);
    if (!Number.isInteger(cantidad) || cantidad <= 0) {
      throw new ErrorNegocio(400, "Cada ítem debe tener una cantidad entera mayor a 0.");
    }
    let clave;
    if (raw?.productoId != null && raw.productoId !== "") {
      const id = Number(raw.productoId);
      if (!Number.isInteger(id) || id <= 0) {
        throw new ErrorNegocio(400, "Ítem con producto inválido.");
      }
      clave = `id:${id}`;
    } else {
      const sku = textoOpcional(raw?.sku, 64);
      if (!sku) throw new ErrorNegocio(400, "Cada ítem debe indicar el producto (SKU).");
      clave = `sku:${sku}`;
    }
    porClave.set(clave, (porClave.get(clave) ?? 0) + cantidad);
  }

  const ids = [];
  const skus = [];
  for (const clave of porClave.keys()) {
    if (clave.startsWith("id:")) ids.push(Number(clave.slice(3)));
    else skus.push(clave.slice(4));
  }
  const productos = await tx.producto.findMany({
    where: { OR: [{ id: { in: ids } }, { sku: { in: skus } }] },
  });

  const resultado = new Map(); // productoId -> { producto, cantidad }
  for (const [clave, cantidad] of porClave) {
    const producto = clave.startsWith("id:")
      ? productos.find((p) => p.id === Number(clave.slice(3)))
      : productos.find((p) => p.sku === clave.slice(4));
    if (!producto) {
      throw new ErrorNegocio(404, `El producto ${clave.slice(clave.indexOf(":") + 1)} no existe.`);
    }
    const previo = resultado.get(producto.id);
    resultado.set(producto.id, { producto, cantidad: (previo?.cantidad ?? 0) + cantidad });
  }

  // Bloquea y relee: el stock/PPP vigente es el de después de obtener el bloqueo
  const ids2 = [...resultado.keys()];
  await bloquearProductos(tx, ids2);
  const frescos = await tx.producto.findMany({ where: { id: { in: ids2 } } });
  return frescos.map((producto) => ({
    producto,
    cantidad: resultado.get(producto.id).cantidad,
  }));
}

async function resolveBodegaPrincipal(tx) {
  const principal = await tx.bodega.findFirst({
    where: { esPrincipal: true },
  });
  if (!principal) {
    throw new ErrorNegocio(409, "No hay una bodega principal configurada.");
  }
  return principal;
}

async function resolveProveedor(tx, body) {
  const id = Number(body.proveedorId ?? body.proveedor?.id);
  if (!Number.isInteger(id) || id <= 0) {
    throw new ErrorNegocio(400, "Debes seleccionar un proveedor.");
  }
  const proveedor = await tx.proveedor.findUnique({ where: { id } });
  if (!proveedor) {
    throw new ErrorNegocio(404, "El proveedor seleccionado no existe.");
  }
  return proveedor;
}

/**
 * Unidades de cada producto que siguen en el proyecto: salidas menos retornos.
 */
async function saldoEnProyecto(tx, proyectoId, productoIds) {
  const filas = await tx.$queryRaw`
    SELECT i."productoId" AS "productoId",
           SUM(CASE WHEN m.tipo = 'SALIDA' THEN i.cantidad ELSE -i.cantidad END)::int AS saldo
    FROM "MovimientoProyectoItem" i
    JOIN "MovimientoProyecto" m ON m.id = i."movimientoId"
    WHERE m."proyectoId" = ${proyectoId}
      AND i."productoId" = ANY(${productoIds}::int[])
    GROUP BY i."productoId"`;
  return new Map(filas.map((f) => [f.productoId, f.saldo]));
}

module.exports = {
  resolveProyecto,
  itemsConProductos,
  resolveBodegaPrincipal,
  resolveProveedor,
  saldoEnProyecto,
};
