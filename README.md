# Fire Stock: inventario de bodega para Fire Prevention

[![CI](https://github.com/MartinVegaE/Capstone/actions/workflows/ci.yml/badge.svg)](https://github.com/MartinVegaE/Capstone/actions/workflows/ci.yml)

Sistema web de inventario hecho para **Fire Prevention SPA**, empresa chilena que instala sistemas contra incendios. Reemplaza el control en planillas: registra cada compra que entra a bodega, cada salida de material a una obra y lo que vuelve, y valoriza el stock con precio promedio ponderado (PPP). Está pensado para trabajadores con poca experiencia digital, que lo usan desde el PC de la bodega, el celular o una tablet.

## Qué hace

- **Inventario de productos** con foto, código, categoría y stock al día.
- **Recepciones de compra** con factura o guía de despacho, que actualizan el stock y el PPP.
- **Salidas y retornos de obra**: cada salida queda asociada a una obra (centro de costo), y solo se puede retornar lo que salió a esa obra.
- **Devoluciones a proveedor** con nota de crédito.
- **Kardex completo**: cada movimiento de stock guarda quién lo hizo, cuándo, a qué obra fue y a qué costo, así el stock siempre cuadra con sus movimientos.
- **Usuarios y roles** (Administrador, Bodeguero, Supervisor y Chofer): solo Administrador y Bodeguero pueden modificar datos.
- **Reportes en planilla (CSV)** de valorización y obras.
- **Interfaz para la bodega**: funciona en computador, celular y tablet, con texto grande, palabras de bodega (obra, salida, recepción) y tema claro u oscuro.

## Capturas

| Inicio | Inventario de productos |
|---|---|
| ![Inicio: tareas del día y productos con stock bajo](.github/capturas/inicio.png) | ![Inventario con fotos, stock y costo promedio](.github/capturas/productos.png) |
| **Salidas y devoluciones de obra** | **Tema oscuro** |
| ![Movimientos de material hacia y desde cada obra](.github/capturas/salidas.png) | ![Inventario en tema oscuro](.github/capturas/productos-oscuro.png) |

<p align="center">
  <img src=".github/capturas/login.png" alt="Ingreso al sistema" width="49%">
</p>

En el celular, el menú pasa a una barra inferior con las tareas principales:

<p align="center">
  <img src=".github/capturas/movil-inicio.png" alt="Inicio en el celular" width="260">
  &nbsp;&nbsp;
  <img src=".github/capturas/movil-salida.png" alt="Formulario de salida a obra en el celular" width="260">
</p>

## Contexto del proyecto

- **Proyecto de título (Capstone)** de Ingeniería en Informática, mención Calidad de Software, Duoc UC, 2025. Lo desarrollamos en equipo Monserrat Vilches, Nicolás Yáñez, Vicente Gutiérrez y Martín Vega, con Scrum, historias de usuario, plan y matriz de pruebas, y validación con usuarios reales de la bodega. La documentación académica está en [`document/`](document/).
- **Continuación (2026):** después del título, Martín Vega retomó el sistema para dejarlo listo para producción, en siete etapas:
  1. Base reproducible: migración de SQLite a PostgreSQL y limpieza de código sobrante.
  2. Autenticación real: sesión JWT en cookie `httpOnly`, permisos por rol y límite de intentos de login.
  3. Integridad del inventario: bloqueo de filas en operaciones simultáneas, restricciones en la base de datos y trazabilidad de cada ajuste.
  4. Backend modular: rutas y servicios separados, validación con zod y errores sin detalles internos.
  5. Frontend: un solo cliente HTTP, permisos visibles en la interfaz y lint limpio.
  6. Despliegue con Docker: nginx, PostgreSQL con usuario sin privilegios y respaldos diarios automáticos (ver [DEPLOY.md](DEPLOY.md)).
  7. Interfaz y calidad: rediseño para celular y usuarios con poca experiencia digital, CI en GitHub Actions y escaneo de secretos.

## Tecnologías

| Capa | Tecnología |
|------|------------|
| Frontend (`frontend/`) | React 19, Vite 7, TanStack Query, Tailwind CSS 4 |
| Backend (`backend/`) | Node.js, Express 5, Prisma 6 |
| Base de datos | PostgreSQL 16 (Docker) |

**Producción:** la guía para instalar en un servidor Linux con Docker (HTTPS, respaldos y actualizaciones) está en [DEPLOY.md](DEPLOY.md).

## Requisitos

- Node.js **22.13 o superior** (ver `.nvmrc`)
- Docker con Docker Compose

## Puesta en marcha (desarrollo)

```bash
# 1. Base de datos
docker compose up -d

# 2. Backend
cd backend
cp .env.example .env          # define JWT_SECRET y SEED_ADMIN_PASSWORD
npm install
npm run db:migrate            # crea las tablas
npm run db:seed               # catálogo base + administrador inicial
npm run dev                   # API en http://localhost:4000

# 3. Frontend (otra terminal)
cd frontend
cp .env.example .env
npm install
npm run dev                   # app en http://localhost:5173 (proxy /api -> :4000)
```

Inicia sesión con el `SEED_ADMIN_EMAIL` y `SEED_ADMIN_PASSWORD` que definiste en `backend/.env`.

## Seguridad

- **Sesión:**
  - JWT en una cookie de sesión `httpOnly` y `SameSite=Strict`, que JavaScript no puede leer. El frontend consulta `/auth/me` para saber quién está conectado.
  - Vence tras `SESSION_IDLE_MINUTES` sin uso y como máximo `SESSION_MAX_HOURS` después del login.
  - Cerrar sesión revoca todas las sesiones del usuario.
- **Contraseñas:**
  - Mínimo 12 caracteres.
  - Cada usuario cambia la suya con "Cambiar contraseña", que pide la actual.
  - Un administrador puede restablecer la de otros desde Usuarios.
- **Mismo origen:** el frontend llama a la API en `/api`. En desarrollo lo redirige el proxy de Vite y en producción el servidor web (nginx). No se necesita CORS.
- **Permisos:**

  | Acción | Roles |
  |--------|-------|
  | Leer datos | cualquier usuario autenticado |
  | Crear, editar o eliminar | `ADMIN`, `WAREHOUSE` |
  | Gestionar usuarios | `ADMIN` |

- **Revocación:** desactivar un usuario o cambiarle la contraseña o el rol cierra sus sesiones abiertas de inmediato.
- **Límite de intentos:** 10 intentos fallidos de login cada 15 minutos, por IP y por cuenta.
- **Producción:** usa `NODE_ENV=production`, para que la cookie solo viaje por HTTPS, y `TRUST_PROXY=1` detrás de nginx (obligatorio). No publiques el puerto 4000: solo nginx debe llegar a la API.
- **Datos de prueba:** `db:import-sqlite` no corre en producción. Importa los usuarios antiguos desactivados, porque sus contraseñas están en el historial público del repositorio. Después ejecuta `npm run db:seed`, que deja al administrador con la contraseña de `SEED_ADMIN_PASSWORD`.

## Integridad del inventario

- **Stock y movimientos:** todo cambio de stock queda en `StockMovimiento` con el usuario que lo hizo, incluidas las ediciones manuales, que se registran como ajuste con su motivo. Así, el stock de cada producto siempre es igual a sus entradas menos sus salidas.
- **PPP:** se recalcula solo con los ingresos de compra; salidas, retornos y devoluciones lo mantienen.
- **Concurrencia:** cada operación bloquea las filas de sus productos (en orden de id), así dos salidas simultáneas no pueden vender el mismo stock.
- **Reglas en la base de datos:** restricciones `CHECK` que impiden stock negativo, cantidades no positivas y costos negativos, aunque falle la aplicación.
- **Retornos:** solo se puede retornar lo que salió a ese proyecto y aún no ha vuelto.
- **Proveedores:** los ingresos exigen un proveedor existente y activo; ya no se crean sobre la marcha.

## Tests

```bash
cd backend
npm test        # usa el schema "test" de la base de datos, no toca tus datos
```

En cada push y pull request, [GitHub Actions](.github/workflows/ci.yml) corre los tests del backend sobre PostgreSQL, el lint y el build del frontend, `npm audit` y un escaneo de secretos con [gitleaks](.gitleaks.toml) sobre todo el historial.

### Datos de prueba (opcional)

En lugar de `npm run db:seed`, puedes cargar los datos de prueba de la versión anterior en SQLite. Para eso, copia el snapshot en `backend/backup/dev.db.backup` (no se versiona) y ejecuta sobre una base vacía:

```bash
npm run db:import-sqlite
npm run db:seed        # habilita al administrador con SEED_ADMIN_PASSWORD
```

Para empezar de cero: `docker compose down -v` y vuelve a migrar.

## Scripts del backend

| Script | Qué hace |
|--------|----------|
| `npm run dev` | API con recarga automática |
| `npm start` | API en modo normal |
| `npm test` | Tests de integración (auth y permisos) |
| `npm run db:migrate` | Aplica las migraciones pendientes |
| `npm run db:migrate:dev` | Crea una migración nueva a partir de `schema.prisma` |
| `npm run db:seed` | Catálogo base y administrador inicial (idempotente) |
| `npm run db:import-sqlite` | Importa los datos de prueba desde SQLite |
| `npm run db:conciliar-stock` | Registra ajustes para que el kardex cuadre con el stock (`-- --dry-run` para solo ver) |
| `npm run db:studio` | Explorador visual de la base de datos |

## Estructura

```
backend/
  index.js            Arranque (y cierre ordenado ante SIGTERM)
  app.js              Middlewares, sesión, permisos y montaje de rutas
  routes/             Un módulo por recurso (productos, ingresos, proyectos, ...)
  services/           Lógica de stock, PPP y operaciones
  lib/                Validación (zod), CSV y utilidades
  auth.js             Sesión (JWT en cookie) y permisos por rol
  config.js           Variables de entorno validadas al arrancar
  tests/              Tests de integración
  prisma/             schema.prisma, migraciones y seed
  scripts/            Importación desde SQLite
frontend/
  src/pages/          Pantallas
  src/lib/            Cliente HTTP y configuración
document/             Entregables del proyecto de título (requisitos, arquitectura 4+1, BPMN, pruebas)
```
