# Despliegue en producción

Guía para instalar Fire Stock en un servidor Linux con Docker. Reemplaza a la "Guía de Despliegue" de la carpeta `document/`, que describe una versión anterior del sistema.

## Arquitectura

```
Navegador ──► web (nginx :80/:443) ──► api (Node, :4000) ──► db (PostgreSQL 16)
                 │  sirve el frontend          │                     ▲
                 │  y redirige /api ───────────┘                     │
                                               backup (pg_dump diario) ┘
```

| Servicio | Qué hace |
|----------|----------|
| `web` | nginx: sirve el frontend y redirige `/api` a la API. Es el único servicio con puertos publicados. |
| `api` | API Express. Corre como usuario sin privilegios y se cierra ordenadamente al detenerse. |
| `migrate` | Aplica las migraciones pendientes al iniciar y termina. La API espera a que termine bien. |
| `db` | PostgreSQL. La aplicación usa el usuario `fire_stock_app`, que no es superusuario y solo es dueño de su base. |
| `backup` | Respaldo con `pg_dump` cada 24 h en `./backups`, con 30 días de retención. |

## 1. Requisitos del servidor

- Linux (por ejemplo, Ubuntu Server 22.04 o 24.04), con 2 GB de RAM y 10 GB de disco libres.
- Docker Engine y el plugin Docker Compose:
  ```bash
  curl -fsSL https://get.docker.com | sudo sh
  sudo usermod -aG docker $USER      # luego cierra la sesión y vuelve a entrar
  docker compose version             # debe responder v2.x o superior
  ```
- Git, para descargar y actualizar el código.

## 2. Descargar el código

```bash
git clone https://github.com/MartinVegaE/Capstone.git fire-stock
cd fire-stock
```

## 3. Configurar las variables

```bash
cp .env.prod.example .env
chmod 600 .env
```

Completa `.env`. Genera cada secreto con:

```bash
openssl rand -base64 48 | tr -d '/+=' | cut -c1-48
```

| Variable | Qué poner |
|----------|-----------|
| `POSTGRES_SUPERUSER_PASSWORD` | Secreto nuevo. Solo se usa para administrar la base de datos. |
| `APP_DB_PASSWORD` | Secreto nuevo, **solo con letras y números** (va dentro de una URL). |
| `JWT_SECRET` | Secreto nuevo de 32 o más caracteres. |
| `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` | Correo y contraseña (12 o más caracteres) del primer administrador. |
| `COOKIE_SECURE` | `true` con HTTPS (recomendado). `false` solo mientras el servidor no tenga HTTPS. |
| `WEB_PORT` | Puerto HTTP publicado (por defecto `80`). |

> Las contraseñas de la base de datos se fijan la primera vez que se crea el volumen de datos. Cambiarlas después en `.env` no las cambia en PostgreSQL (ver "Cambiar contraseñas de la base de datos").

## 4. Levantar el sistema

```bash
docker compose -f docker-compose.prod.yml up -d --build
docker compose -f docker-compose.prod.yml ps
```

`migrate` debe aparecer como `exited (0)`, y `api`, `db` y `web` como `healthy`.

Crea el administrador inicial y el catálogo base (bodega principal, categorías y subcategorías):

```bash
docker compose -f docker-compose.prod.yml run --rm migrate npm run db:seed
```

Luego:

1. Entra a `http://<servidor>/` con `SEED_ADMIN_EMAIL` y `SEED_ADMIN_PASSWORD`.
2. Cambia la contraseña con **Cambiar contraseña** (arriba a la derecha).
3. **Borra `SEED_ADMIN_PASSWORD` de `.env`.** Si quedara definida, volver a ejecutar `db:seed` restablecería la contraseña del administrador.
4. Crea los demás usuarios desde **Usuarios**.

> No uses `db:import-sqlite` en producción: carga datos de prueba y se niega a correr con `NODE_ENV=production`.

## 5. HTTPS (recomendado)

Sin HTTPS, las contraseñas viajan sin cifrar por la red de la empresa. Necesitas un certificado para el nombre con el que se accede al servidor. Puede ser el certificado de la empresa, uno de Let's Encrypt si el servidor tiene un dominio público, o uno emitido por una CA interna.

1. Copia el certificado y su clave:
   ```bash
   mkdir -p deploy/certs deploy/nginx
   cp /ruta/fullchain.pem deploy/certs/fullchain.pem
   cp /ruta/privkey.pem   deploy/certs/privkey.pem
   chmod 600 deploy/certs/privkey.pem
   cp frontend/nginx/https.conf.example deploy/nginx/https.conf
   ```
2. En `docker-compose.prod.yml`, servicio `web`, descomenta el puerto `443` y los dos volúmenes.
3. En `.env`, pon `COOKIE_SECURE=true`.
4. Aplica los cambios: `docker compose -f docker-compose.prod.yml up -d`.

## 6. Respaldos

- **Dónde quedan:** el servicio `backup` deja un archivo `backups/fire_stock_AAAA-MM-DD_HHMM.dump` cada 24 horas y borra los de más de 30 días.
- **Ajustes:** `BACKUP_INTERVALO_SEG` (intervalo) y `BACKUP_RETENCION_DIAS` (retención) en `.env`.
- **Copia fuera del servidor:** un respaldo que vive en el mismo disco no protege ante una falla del servidor. Copia la carpeta a otro equipo o NAS, por ejemplo con un cron diario:
  ```bash
  rsync -a backups/ usuario@nas:/respaldos/fire-stock/
  ```
- **Respaldo manual** (por ejemplo, antes de actualizar):
  ```bash
  docker compose -f docker-compose.prod.yml exec backup pg_dump --format=custom --file=/backups/manual_$(date +%F).dump
  ```

### Restaurar un respaldo

Esto reemplaza los datos actuales.

```bash
docker compose -f docker-compose.prod.yml stop api web
docker compose -f docker-compose.prod.yml exec backup \
  pg_restore --clean --if-exists --no-owner --dbname=fire_stock /backups/<archivo>.dump
docker compose -f docker-compose.prod.yml start api web
```

## 7. Actualizar a una nueva versión

```bash
docker compose -f docker-compose.prod.yml exec backup pg_dump --format=custom --file=/backups/antes_de_actualizar.dump
git pull
docker compose -f docker-compose.prod.yml up -d --build
```

`migrate` aplica automáticamente las migraciones nuevas antes de que arranque la API.

## 8. Operación diaria

| Tarea | Comando |
|-------|---------|
| Estado de los servicios | `docker compose -f docker-compose.prod.yml ps` |
| Registro de la API (sin datos personales) | `docker compose -f docker-compose.prod.yml logs -f api` |
| Reiniciar la API | `docker compose -f docker-compose.prod.yml restart api` |
| Detener todo | `docker compose -f docker-compose.prod.yml down` (**no** uses `-v`: borraría la base de datos) |
| Salud de la API | `curl http://<servidor>/api/health` → `{"ok":true}` |

**Firewall:** abre solo los puertos 80 y 443. Docker publica únicamente el puerto del servicio `web`; la API (4000) y PostgreSQL (5432) no quedan expuestos.

### Cambiar contraseñas de la base de datos

```bash
docker compose -f docker-compose.prod.yml exec db psql -U postgres -c "ALTER USER fire_stock_app PASSWORD '<nueva>'"
# Actualiza APP_DB_PASSWORD en .env y luego:
docker compose -f docker-compose.prod.yml up -d
```

## 9. Solución de problemas

| Síntoma | Causa probable |
|---------|----------------|
| `migrate` termina con error | Revisa `docker compose -f docker-compose.prod.yml logs migrate`. Lo más común es que `APP_DB_PASSWORD` tenga caracteres especiales: usa solo letras y números. |
| El login no mantiene la sesión | Entras por `http://` con `COOKIE_SECURE=true`. Activa HTTPS, o pon `COOKIE_SECURE=false` mientras tanto. |
| "Demasiados intentos" para todos los usuarios a la vez | Hay otro proxy delante del servidor: súmale 1 a `TRUST_PROXY`. |
| La API no arranca: "Configuración inválida" | El mensaje indica qué variable falta o es inválida (por ejemplo, `JWT_SECRET` muy corto). |
