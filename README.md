# Fire Stock

Sistema web de inventario para **Fire Prevention SPA**: catálogo de productos, ingresos de compra, salidas y retornos de proyectos (centros de costo), devoluciones a proveedor y valorización por precio promedio ponderado (PPP).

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
document/             Documentación académica del proyecto
```
