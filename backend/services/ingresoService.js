// services/ingresoService.js
const { RefTipo, TipoDocumento } = require("@prisma/client");
const prisma = require("../db");
const { ErrorNegocio } = require("../errores");
const { bloquearProductos, registrarEntradaCompra } = require("./stockService");

const MAX_ITEMS = 200;
const MAX_COSTO = 9_999_999_999.99; // Decimal(12, 2)
// Alias que enviaban versiones anteriores del formulario
const ALIAS_DOCUMENTO = { GUIA: "GUIA_DESPACHO", NC: "NOTA_CREDITO" };

function texto(valor, max) {
  if (valor === undefined || valor === null) return null;
  if (typeof valor !== "string") return null;
  const t = valor.trim();
  return t === "" ? null : t.slice(0, max);
}

function validarItem(item, i) {
  const n = i + 1;
  if (!item || typeof item !== "object") {
    throw new ErrorNegocio(400, `El ítem ${n} no es válido.`);
  }
  const sku = texto(item.sku, 64);
  if (!sku) throw new ErrorNegocio(400, `El ítem ${n} debe tener SKU.`);

  const cantidad = Number(item.cantidad);
  if (!Number.isInteger(cantidad) || cantidad <= 0 || cantidad > 1_000_000) {
    throw new ErrorNegocio(400, `La cantidad del ítem ${sku} debe ser un entero mayor a 0.`);
  }

  const costo = Number(item.costoUnitario);
  if (!Number.isFinite(costo) || costo < 0 || costo > MAX_COSTO) {
    throw new ErrorNegocio(400, `El costo unitario del ítem ${sku} debe ser un número mayor o igual a 0.`);
  }
  // Tolerancia por punto flotante (19.99 * 100 = 1998.9999...)
  if (Math.abs(Math.round(costo * 100) - costo * 100) > 1e-6) {
    throw new ErrorNegocio(400, `El costo unitario del ítem ${sku} admite como máximo 2 decimales.`);
  }

  let stockMinimo = 0;
  if (item.stockMinimo !== undefined && item.stockMinimo !== null && item.stockMinimo !== "") {
    stockMinimo = Number(item.stockMinimo);
    if (!Number.isInteger(stockMinimo) || stockMinimo < 0) {
      throw new ErrorNegocio(400, `El stock mínimo del ítem ${sku} debe ser un entero mayor o igual a 0.`);
    }
  }

  const subcategoriaId =
    item.subcategoriaId === undefined || item.subcategoriaId === null || item.subcategoriaId === ""
      ? null
      : Number(item.subcategoriaId);
  if (subcategoriaId !== null && (!Number.isInteger(subcategoriaId) || subcategoriaId <= 0)) {
    throw new ErrorNegocio(400, `La subcategoría del ítem ${sku} no es válida.`);
  }

  return {
    sku,
    nombre: texto(item.nombre, 200),
    categoriaCodigo: texto(item.categoriaCodigo, 10),
    subcategoriaId,
    subcategoriaNombre: texto(item.subcategoriaNombre, 100),
    cantidad,
    costoUnitario: costo,
    stockMinimo,
    imagenUrl: texto(item.imagenUrl, 500),
  };
}

/**
 * Valida el payload completo antes de abrir la transacción.
 */
function validarIngreso(payload) {
  if (!payload || typeof payload !== "object") {
    throw new ErrorNegocio(400, "Datos del ingreso inválidos.");
  }
  const { items } = payload;
  if (!Array.isArray(items) || items.length === 0) {
    throw new ErrorNegocio(400, "El ingreso debe tener al menos un ítem.");
  }
  if (items.length > MAX_ITEMS) {
    throw new ErrorNegocio(400, `Un ingreso admite como máximo ${MAX_ITEMS} ítems.`);
  }

  const proveedorId = Number(payload.proveedorId ?? payload.proveedor?.id);
  if (!Number.isInteger(proveedorId) || proveedorId <= 0) {
    throw new ErrorNegocio(400, "Debes seleccionar un proveedor existente.");
  }

  let tipoDocumento = TipoDocumento.GUIA_DESPACHO;
  if (payload.tipoDocumento) {
    const tipo = ALIAS_DOCUMENTO[payload.tipoDocumento] ?? payload.tipoDocumento;
    if (!Object.values(TipoDocumento).includes(tipo)) {
      throw new ErrorNegocio(400, "Tipo de documento inválido.");
    }
    tipoDocumento = tipo;
  }

  const bodegaId =
    payload.bodegaId === undefined || payload.bodegaId === null ? null : Number(payload.bodegaId);
  if (bodegaId !== null && (!Number.isInteger(bodegaId) || bodegaId <= 0)) {
    throw new ErrorNegocio(400, "Bodega inválida.");
  }

  return {
    proveedorId,
    bodegaId,
    tipoDocumento,
    numeroDocumento: texto(payload.numeroDocumento, 100) ?? "SIN_NUMERO",
    observacion: texto(payload.observacion, 1000),
    items: items.map(validarItem),
  };
}

async function crearProducto(tx, item, proveedorId) {
  if (!item.nombre) {
    throw new ErrorNegocio(400, `El producto ${item.sku} no existe: indica su nombre para crearlo.`);
  }
  if (!item.categoriaCodigo) {
    throw new ErrorNegocio(
      400,
      `El producto ${item.sku} no existe: indica su categoría (EXT, DET, ACF o FUN).`
    );
  }
  const categoria = await tx.categoria.findUnique({ where: { codigo: item.categoriaCodigo } });
  if (!categoria) {
    throw new ErrorNegocio(400, `La categoría ${item.categoriaCodigo} no existe.`);
  }

  let subcategoriaId = null;
  if (item.subcategoriaId) {
    const sub = await tx.subcategoria.findUnique({ where: { id: item.subcategoriaId } });
    if (!sub || sub.categoriaId !== categoria.id) {
      throw new ErrorNegocio(400, `La subcategoría del producto ${item.sku} no pertenece a ${categoria.codigo}.`);
    }
    subcategoriaId = sub.id;
  } else if (item.subcategoriaNombre) {
    const sub = await tx.subcategoria.findUnique({
      where: { categoriaId_nombre: { categoriaId: categoria.id, nombre: item.subcategoriaNombre } },
    });
    if (!sub) {
      throw new ErrorNegocio(400, `La subcategoría "${item.subcategoriaNombre}" no existe en ${categoria.codigo}.`);
    }
    subcategoriaId = sub.id;
  }

  return tx.producto.create({
    data: {
      sku: item.sku,
      nombre: item.nombre,
      categoriaId: categoria.id,
      subcategoriaId,
      proveedorId,
      stock: 0,
      stockMinimo: item.stockMinimo,
      imagenUrl: item.imagenUrl,
      ppp: 0,
    },
  });
}

/**
 * Registra un ingreso de compra: cabecera, ítems, stock y PPP de cada producto.
 * Los productos que no existen se crean (con su categoría); los proveedores no.
 */
async function crearIngreso(payload, usuarioId = null) {
  const datos = validarIngreso(payload);

  return prisma.$transaction(async (tx) => {
    const proveedor = await tx.proveedor.findUnique({ where: { id: datos.proveedorId } });
    if (!proveedor || !proveedor.activo) {
      throw new ErrorNegocio(400, "El proveedor no existe o está inactivo.");
    }

    const bodega = datos.bodegaId
      ? await tx.bodega.findUnique({ where: { id: datos.bodegaId } })
      : await tx.bodega.findFirst({ where: { esPrincipal: true } });
    if (!bodega) {
      throw new ErrorNegocio(400, "No hay una bodega principal configurada.");
    }

    // Bloquea los productos existentes antes de tocarlos (orden por id: sin deadlocks)
    const existentes = await tx.producto.findMany({
      where: { sku: { in: datos.items.map((it) => it.sku) } },
      select: { id: true, sku: true },
    });
    await bloquearProductos(tx, existentes.map((p) => p.id));
    const idPorSku = new Map(existentes.map((p) => [p.sku, p.id]));

    const ingreso = await tx.ingreso.create({
      data: {
        proveedorId: proveedor.id,
        bodegaId: bodega.id,
        tipoDocumento: datos.tipoDocumento,
        numeroDocumento: datos.numeroDocumento,
        observacion: datos.observacion,
        usuarioId,
      },
    });

    for (const item of datos.items) {
      let productoId = idPorSku.get(item.sku);
      if (!productoId) {
        const nuevo = await crearProducto(tx, item, proveedor.id);
        productoId = nuevo.id;
        idPorSku.set(item.sku, productoId);
      }

      await tx.ingresoItem.create({
        data: {
          ingresoId: ingreso.id,
          productoId,
          cantidad: item.cantidad,
          costoUnitario: item.costoUnitario,
        },
      });

      await registrarEntradaCompra(tx, {
        productoId,
        cantidad: item.cantidad,
        costoUnitario: item.costoUnitario,
        refTipo: RefTipo.INGRESO,
        refId: ingreso.id,
        usuarioId,
      });
    }

    return { ingreso };
  });
}

module.exports = { crearIngreso, validarIngreso };
