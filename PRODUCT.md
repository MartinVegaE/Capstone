# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Trabajadores de Fire Prevention SPA, empresa chilena que instala sistemas contra incendios. La mayoría no está familiarizada con la tecnología.

| Rol en el sistema | Quién es | Qué hace |
|---|---|---|
| Bodega (`WAREHOUSE`) | Bodeguero | Recibe material de proveedores, entrega material para las obras, recibe lo que vuelve y devuelve a proveedores |
| Chofer (`DRIVER`) | Lleva material a las obras | Consulta stock y movimientos (solo lectura) |
| Supervisor (`SUPERVISOR`) | Jefe de obra o supervisor | Consulta stock y movimientos (solo lectura) |
| Administrador (`ADMIN`) | Encargado del sistema | Todo lo anterior, más proveedores, obras y usuarios |

Usan el sistema desde el PC de la bodega u oficina, desde el celular y desde tablets en la bodega.

## Product Purpose

Fire Stock es el inventario de bodega de la empresa. Muestra qué material hay, registra lo que entra (compras), lo que sale a cada obra y lo que vuelve, y valoriza el stock con precio promedio ponderado.

El sistema funciona si un trabajador sin experiencia digital puede entrar y registrar una entrada o salida de material sin ayuda y sin equivocarse.

## Positioning

Es una herramienta interna, no un producto que se vende. Se diferencia de una planilla porque cada movimiento de stock queda registrado con quién lo hizo, a qué obra fue y a qué costo, y el stock siempre cuadra con sus movimientos.

## Operating Context

- **Uso:** en bodega y en obra, muchas veces de pie, con apuro o con guantes, y con la atención repartida en otras tareas.
- **Instalación:** en un servidor de la propia empresa (Docker en Linux), con acceso desde la red interna.
- **Inicio de sesión:**
  - Cada trabajador entra con el correo y la contraseña que le entrega el administrador. No hay registro abierto.
  - Si olvida la contraseña, la restablece el administrador.
  - La sesión se cierra tras 15 minutos sin uso (con un aviso 1 minuto antes) y como máximo 10 horas después de iniciarla.
  - Tras 10 intentos fallidos, el login se bloquea 15 minutos.
- **Documentos que se registran:** factura, guía de despacho y nota de crédito del proveedor. Cada obra tiene un código (P-001).

## Capabilities and Constraints

- **Pantallas:** login, inicio, inventario de productos (con foto), recepciones de compra, salidas y retornos de obra, devoluciones a proveedor, obras (centros de costo), proveedores y usuarios.
- **Permisos:** escriben solo Administrador y Bodega; el resto solo puede leer.
- **Vocabulario:**
  - Debe ser simple y de bodega (por ejemplo, "salida a obra" en vez de "egreso", "código" en vez de "SKU").
  - El dueño puede querer cambiar los términos más adelante, así que los textos visibles deben poder cambiarse en un solo lugar, sin tocar cada pantalla.
- **Costos:** el precio promedio ponderado y los costos son información de Administrador y Bodega.
- **Idioma:** español de Chile.
- **Restricciones técnicas:** el frontend se sirve detrás de nginx con una CSP estricta (`script-src 'self'`, sin scripts en línea; fuentes solo propias o `data:`).

## Brand Commitments

- **Nombre visible:** Fire Prevention, con el sistema presentado como inventario de bodega.
- **Colores:**
  - La interfaz debe respetar los colores del logo: azul (de #285890 a #3880C0) sobre blanco.
  - Se pueden sumar otros colores, pero los de la empresa mandan.
- **Tema:** claro u oscuro, a elección de cada usuario.

## Evidence on Hand

- **Logo:** solo el ícono de Fire Prevention, PNG de 192×192 en `frontend/src/assets/fp-icon.png` y `frontend/public/fp-icon.png`. No hay logotipo con nombre ni versión vectorial.
- **Fotos:** los productos tienen fotos reales que se muestran en Inventario.
- **Faltan:** testimonios, métricas de uso y manual de marca. No se deben inventar.

## Product Principles

1. **El trabajador no traduce.** Cada pantalla habla en palabras de bodega y obra, con un solo nombre por cosa.
2. **Una tarea a la vez.** La acción principal de cada pantalla se ve primero y es grande.
3. **Funciona en el equipo que haya a mano.** PC, celular y tablet son igual de importantes.
4. **Errores que dicen qué hacer.** Un mensaje de error explica qué pasó y cómo seguir, sin tecnicismos.
5. **El stock es confiable.** Nada en la interfaz debe sugerir datos o funciones que no existen.

## Accessibility & Inclusion

- **Público:** usuarios con poca experiencia digital y posiblemente con vista cansada, así que texto base de 16 px y controles grandes, fáciles de tocar en pantalla táctil.
- **Contraste:** WCAG AA como mínimo, en el tema claro y en el oscuro.
- **Formularios:** etiquetas unidas a sus campos, y nada que se indique solo con color.
