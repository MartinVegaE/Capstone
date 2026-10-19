#!/bin/sh
# Se ejecuta UNA vez, al crear el volumen de datos de PostgreSQL.
# Crea el usuario de la aplicación (sin privilegios de superusuario) y su base,
# de la que es dueño: puede migrar y operar solo esa base.
set -eu

psql -v ON_ERROR_STOP=1 \
  --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
  -v app_user="$APP_DB_USER" -v app_pass="$APP_DB_PASSWORD" -v app_db="$APP_DB_NAME" <<'EOSQL'
CREATE ROLE :"app_user" LOGIN PASSWORD :'app_pass' NOSUPERUSER NOCREATEDB NOCREATEROLE;
CREATE DATABASE :"app_db" OWNER :"app_user";
REVOKE ALL ON DATABASE :"app_db" FROM PUBLIC;
EOSQL

echo "Usuario de aplicación $APP_DB_USER y base $APP_DB_NAME creados."
