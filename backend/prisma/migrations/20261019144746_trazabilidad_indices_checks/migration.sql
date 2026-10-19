-- AlterTable
ALTER TABLE "DevolucionProveedor" ADD COLUMN     "usuarioId" INTEGER;

-- AlterTable
ALTER TABLE "Ingreso" ADD COLUMN     "usuarioId" INTEGER;

-- AlterTable
ALTER TABLE "MovimientoProyecto" ADD COLUMN     "usuarioId" INTEGER;

-- AlterTable
ALTER TABLE "StockMovimiento" ADD COLUMN     "motivo" TEXT,
ADD COLUMN     "usuarioId" INTEGER;

-- CreateIndex
CREATE INDEX "DevolucionProveedor_proveedorId_idx" ON "DevolucionProveedor"("proveedorId");

-- CreateIndex
CREATE INDEX "DevolucionProveedor_bodegaId_idx" ON "DevolucionProveedor"("bodegaId");

-- CreateIndex
CREATE INDEX "DevolucionProveedor_usuarioId_idx" ON "DevolucionProveedor"("usuarioId");

-- CreateIndex
CREATE INDEX "DevolucionProveedorItem_devolucionId_idx" ON "DevolucionProveedorItem"("devolucionId");

-- CreateIndex
CREATE INDEX "DevolucionProveedorItem_productoId_idx" ON "DevolucionProveedorItem"("productoId");

-- CreateIndex
CREATE INDEX "Ingreso_proveedorId_idx" ON "Ingreso"("proveedorId");

-- CreateIndex
CREATE INDEX "Ingreso_bodegaId_idx" ON "Ingreso"("bodegaId");

-- CreateIndex
CREATE INDEX "Ingreso_usuarioId_idx" ON "Ingreso"("usuarioId");

-- CreateIndex
CREATE INDEX "IngresoItem_ingresoId_idx" ON "IngresoItem"("ingresoId");

-- CreateIndex
CREATE INDEX "IngresoItem_productoId_idx" ON "IngresoItem"("productoId");

-- CreateIndex
CREATE INDEX "MovimientoProyecto_proyectoId_idx" ON "MovimientoProyecto"("proyectoId");

-- CreateIndex
CREATE INDEX "MovimientoProyecto_bodegaId_idx" ON "MovimientoProyecto"("bodegaId");

-- CreateIndex
CREATE INDEX "MovimientoProyecto_usuarioId_idx" ON "MovimientoProyecto"("usuarioId");

-- CreateIndex
CREATE INDEX "MovimientoProyectoItem_movimientoId_idx" ON "MovimientoProyectoItem"("movimientoId");

-- CreateIndex
CREATE INDEX "MovimientoProyectoItem_productoId_idx" ON "MovimientoProyectoItem"("productoId");

-- CreateIndex
CREATE INDEX "Producto_categoriaId_idx" ON "Producto"("categoriaId");

-- CreateIndex
CREATE INDEX "Producto_subcategoriaId_idx" ON "Producto"("subcategoriaId");

-- CreateIndex
CREATE INDEX "Producto_proveedorId_idx" ON "Producto"("proveedorId");

-- CreateIndex
CREATE INDEX "StockMovimiento_usuarioId_idx" ON "StockMovimiento"("usuarioId");

-- AddForeignKey
ALTER TABLE "Ingreso" ADD CONSTRAINT "Ingreso_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockMovimiento" ADD CONSTRAINT "StockMovimiento_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MovimientoProyecto" ADD CONSTRAINT "MovimientoProyecto_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DevolucionProveedor" ADD CONSTRAINT "DevolucionProveedor_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Reglas de integridad que la base de datos garantiza aunque falle la aplicación
-- (Prisma no modela CHECK; no las elimina en migraciones futuras).
ALTER TABLE "Producto"
  ADD CONSTRAINT "Producto_stock_no_negativo" CHECK ("stock" >= 0),
  ADD CONSTRAINT "Producto_stockMinimo_no_negativo" CHECK ("stockMinimo" >= 0),
  ADD CONSTRAINT "Producto_ppp_no_negativo" CHECK ("ppp" >= 0);

ALTER TABLE "IngresoItem"
  ADD CONSTRAINT "IngresoItem_cantidad_positiva" CHECK ("cantidad" > 0),
  ADD CONSTRAINT "IngresoItem_costo_no_negativo" CHECK ("costoUnitario" >= 0);

ALTER TABLE "MovimientoProyectoItem"
  ADD CONSTRAINT "MovimientoProyectoItem_cantidad_positiva" CHECK ("cantidad" > 0);

ALTER TABLE "DevolucionProveedorItem"
  ADD CONSTRAINT "DevolucionProveedorItem_cantidad_positiva" CHECK ("cantidad" > 0);

ALTER TABLE "StockMovimiento"
  ADD CONSTRAINT "StockMovimiento_cantidad_positiva" CHECK ("cantidad" > 0),
  ADD CONSTRAINT "StockMovimiento_ppp_no_negativo" CHECK ("pppAntes" >= 0 AND "pppDespues" >= 0);
