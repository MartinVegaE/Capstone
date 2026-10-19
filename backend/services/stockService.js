// services/stockService.js
// Toda modificación de stock pasa por aquí y deja un registro en StockMovimiento.
// Las funciones reciben el cliente de una transacción (tx) y bloquean la fila del
// producto, así dos operaciones concurrentes no pisan el stock ni el PPP.
const { Prisma, MovimientoTipo, RefTipo } = require("@prisma/client");
const { ErrorNegocio } = require("../errores");

const Decimal = Prisma.Decimal;

function toDecimal(value) {
  if (value instanceof Decimal) return value;
  if (value === null || value === undefined) return new Decimal(0);
  return new Decimal(value);
}

/**
 * Bloquea las filas de los productos hasta el fin de la transacción, en orden de id
 * para no provocar deadlocks entre operaciones con varios ítems.
 */
async function bloquearProductos(tx, ids) {
  const unicos = [...new Set(ids.map(Number))].sort((a, b) => a - b);
  if (unicos.length === 0) return;
  await tx.$queryRaw`SELECT id FROM "Producto" WHERE id = ANY(${unicos}::int[]) ORDER BY id FOR UPDATE`;
}

async function productoBloqueado(tx, productoId) {
  await bloquearProductos(tx, [productoId]);
  const producto = await tx.producto.findUnique({ where: { id: productoId } });
  if (!producto) {
    throw new ErrorNegocio(404, `Producto con id ${productoId} no encontrado.`);
  }
  return producto;
}

function exigirCantidad(cantidad) {
  if (!Number.isInteger(cantidad) || cantidad <= 0) {
    throw new ErrorNegocio(400, "La cantidad debe ser un número entero mayor a 0.");
  }
}

/**
 * ENTRADA DE COMPRA: suma stock y recalcula el PPP (promedio ponderado).
 */
async function registrarEntradaCompra(
  tx,
  { productoId, cantidad, costoUnitario, refTipo, refId, usuarioId = null }
) {
  exigirCantidad(cantidad);
  const producto = await productoBloqueado(tx, productoId);

  const stockAntes = producto.stock;
  const pppAntes = toDecimal(producto.ppp);
  const costo = toDecimal(costoUnitario);
  const stockDespues = stockAntes + cantidad;

  // PPP = (valor actual + valor de la compra) / stock resultante
  const pppDespues =
    stockDespues > 0
      ? pppAntes.mul(stockAntes).add(costo.mul(cantidad)).div(stockDespues)
      : costo;

  await tx.producto.update({
    where: { id: productoId },
    data: { stock: stockDespues, ppp: pppDespues },
  });

  await tx.stockMovimiento.create({
    data: {
      productoId,
      tipo: MovimientoTipo.IN,
      cantidad,
      costoUnitario: costo,
      pppAntes,
      pppDespues,
      refTipo,
      refId,
      usuarioId,
    },
  });
}

/**
 * SALIDA: resta stock (salidas a proyecto, devoluciones a proveedor). No cambia el PPP.
 */
async function registrarSalida(tx, { productoId, cantidad, refTipo, refId, usuarioId = null }) {
  exigirCantidad(cantidad);
  const producto = await productoBloqueado(tx, productoId);

  if (producto.stock < cantidad) {
    throw new ErrorNegocio(
      409,
      `Stock insuficiente para ${producto.sku} (${producto.nombre}): hay ${producto.stock}, se pidieron ${cantidad}.`
    );
  }

  const ppp = toDecimal(producto.ppp);
  await tx.producto.update({
    where: { id: productoId },
    data: { stock: producto.stock - cantidad },
  });

  await tx.stockMovimiento.create({
    data: {
      productoId,
      tipo: MovimientoTipo.OUT,
      cantidad,
      costoUnitario: ppp,
      pppAntes: ppp,
      pppDespues: ppp,
      refTipo,
      refId,
      usuarioId,
    },
  });
}

/**
 * ENTRADA SIN COSTO: material que vuelve desde un proyecto. Suma stock sin cambiar el PPP.
 */
async function registrarEntradaRetorno(
  tx,
  { productoId, cantidad, refTipo, refId, usuarioId = null }
) {
  exigirCantidad(cantidad);
  const producto = await productoBloqueado(tx, productoId);
  const ppp = toDecimal(producto.ppp);

  await tx.producto.update({
    where: { id: productoId },
    data: { stock: producto.stock + cantidad },
  });

  await tx.stockMovimiento.create({
    data: {
      productoId,
      tipo: MovimientoTipo.IN,
      cantidad,
      costoUnitario: ppp,
      pppAntes: ppp,
      pppDespues: ppp,
      refTipo,
      refId,
      usuarioId,
    },
  });
}

/**
 * AJUSTE MANUAL: lleva el stock a `stockNuevo` dejando un movimiento con el motivo.
 * No cambia el PPP. Devuelve el producto actualizado.
 */
async function registrarAjuste(tx, { productoId, stockNuevo, motivo, usuarioId = null }) {
  if (!Number.isInteger(stockNuevo) || stockNuevo < 0) {
    throw new ErrorNegocio(400, "El stock debe ser un número entero mayor o igual a 0.");
  }
  const producto = await productoBloqueado(tx, productoId);
  const diferencia = stockNuevo - producto.stock;
  if (diferencia === 0) return producto;

  const ppp = toDecimal(producto.ppp);
  const actualizado = await tx.producto.update({
    where: { id: productoId },
    data: { stock: stockNuevo },
  });

  await tx.stockMovimiento.create({
    data: {
      productoId,
      tipo: diferencia > 0 ? MovimientoTipo.IN : MovimientoTipo.OUT,
      cantidad: Math.abs(diferencia),
      costoUnitario: ppp,
      pppAntes: ppp,
      pppDespues: ppp,
      refTipo: RefTipo.AJUSTE,
      refId: null,
      motivo: String(motivo || "Ajuste manual").slice(0, 300),
      usuarioId,
    },
  });
  return actualizado;
}

module.exports = {
  bloquearProductos,
  registrarEntradaCompra,
  registrarSalida,
  registrarEntradaRetorno,
  registrarAjuste,
};
