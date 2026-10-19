# Fire Stock

Sistema web de inventario para **Fire Prevention SPA**: catálogo de productos, ingresos de compra, salidas y retornos de proyectos (centros de costo), devoluciones a proveedor y valorización por precio promedio ponderado (PPP).

| Capa | Tecnología |
|------|------------|
| Frontend (`frontend/`) | React 19, Vite 7, TanStack Query, Tailwind CSS 4 |
| Backend (`backend/`) | Node.js, Express 5, Prisma 6 |
| Base de datos | PostgreSQL 16 (Docker) |

## Requisitos

- Node.js **22.13 o superior** (ver `.nvmrc`)
- Docker con Docker Compose

## Puesta en marcha (desarrollo)

```bash
# 1. Base de datos
docker compose up -d

# 2. Backend
cd backend
cp .env.example .env          # define SEED_ADMIN_PASSWORD (12+ caracteres)
npm install
npm run db:migrate            # crea las tablas
npm run db:seed               # catálogo base + administrador inicial
npm run dev                   # API en http://localhost:4000

# 3. Frontend (otra terminal)
cd frontend
cp .env.example .env
npm install
npm run dev                   # app en http://localhost:5173
```

Inicia sesión con el `SEED_ADMIN_EMAIL` y `SEED_ADMIN_PASSWORD` que definiste en `backend/.env`.

### Datos de prueba (opcional)

En lugar de `npm run db:seed`, puedes cargar los datos de prueba de la versión anterior en SQLite. Para eso, copia el snapshot en `backend/backup/dev.db.backup` (no se versiona) y ejecuta sobre una base vacía:

```bash
npm run db:import-sqlite
```

Para empezar de cero: `docker compose down -v` y vuelve a migrar.

## Scripts del backend

| Script | Qué hace |
|--------|----------|
| `npm run dev` | API con recarga automática |
| `npm start` | API en modo normal |
| `npm run db:migrate` | Aplica las migraciones pendientes |
| `npm run db:migrate:dev` | Crea una migración nueva a partir de `schema.prisma` |
| `npm run db:seed` | Catálogo base y administrador inicial (idempotente) |
| `npm run db:import-sqlite` | Importa los datos de prueba desde SQLite |
| `npm run db:studio` | Explorador visual de la base de datos |

## Estructura

```
backend/
  index.js            API (rutas Express)
  services/           Lógica de stock y PPP
  prisma/             schema.prisma, migraciones y seed
  scripts/            Importación desde SQLite
frontend/
  src/pages/          Pantallas
  src/lib/            Cliente HTTP y configuración
document/             Documentación académica del proyecto
```
