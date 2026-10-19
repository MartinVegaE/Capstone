/**
 * Concilia el kardex con el stock: para cada producto cuyo stock no coincide con la
 * suma de sus movimientos (entradas - salidas), registra un ajuste por la diferencia.
 * No cambia el stock ni el PPP: solo deja constancia de cambios que se hicieron sin
 * movimiento (datos anteriores a la Fase 2). Es idempotente.
 *
 * Uso: npm run db:conciliar-stock            (aplica)
 *      npm run db:conciliar-stock -- --dry-run  (solo muestra)
 */
require("dotenv").config({ quiet: true });
const { MovimientoTipo, RefTipo } = require("@prisma/client");
const prisma = require("../db");
const { bloquearProductos } = require("../services/stockService");

const MOTIVO = "Conciliación: stock registrado sin movimiento (datos anteriores a la trazabilidad)";
const soloMostrar = process.argv.includes("--dry-run");

async function main() {
  const diferencias = await prisma.$queryRaw`
    SELECT p.id, p.sku, p.stock,
           COALESCE(SUM(CASE WHEN m.tipo = 'IN' THEN m.cantidad
                             WHEN m.tipo = 'OUT' THEN -m.cantidad ELSE 0 END), 0)::int AS kardex
    FROM "Producto" p LEFT JOIN "StockMovimiento" m ON m."productoId" = p.id
    GROUP BY p.id
    HAVING p.stock <> COALESCE(SUM(CASE WHEN m.tipo = 'IN' THEN m.cantidad
                                        WHEN m.tipo = 'OUT' THEN -m.cantidad ELSE 0 END), 0)
    ORDER BY p.id`;

  if (diferencias.length === 0) {
    console.log("✅ El kardex ya cuadra con el stock de todos los productos.");
    return;
  }

  console.table(
    diferencias.map((d) => ({ sku: d.sku, stock: d.stock, kardex: d.kardex, ajuste: d.stock - d.kardex }))
  );
  if (soloMostrar) {
    console.log(`(--dry-run) Se registrarían ${diferencias.length} ajustes.`);
    return;
  }

  await prisma.$transaction(async (tx) => {
    await bloquearProductos(tx, diferencias.map((d) => d.id));
    for (const d of diferencias) {
      // Se recalcula con la fila bloqueada por si algo cambió desde la consulta
      const [{ stock, ppp, kardex }] = await tx.$queryRaw`
        SELECT p.stock, p.ppp,
               COALESCE(SUM(CASE WHEN m.tipo = 'IN' THEN m.cantidad
                                 WHEN m.tipo = 'OUT' THEN -m.cantidad ELSE 0 END), 0)::int AS kardex
        FROM "Producto" p LEFT JOIN "StockMovimiento" m ON m."productoId" = p.id
        WHERE p.id = ${d.id}
        GROUP BY p.id`;
      const diferencia = stock - kardex;
      if (diferencia === 0) continue;

      await tx.stockMovimiento.create({
        data: {
          productoId: d.id,
          tipo: diferencia > 0 ? MovimientoTipo.IN : MovimientoTipo.OUT,
          cantidad: Math.abs(diferencia),
          costoUnitario: ppp,
          pppAntes: ppp,
          pppDespues: ppp,
          refTipo: RefTipo.AJUSTE,
          motivo: MOTIVO,
        },
      });
    }
  });
  console.log(`✅ Se registraron ${diferencias.length} ajustes de conciliación.`);
}

main()
  .catch((e) => {
    console.error("❌ Error en la conciliación:", e.message || e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
