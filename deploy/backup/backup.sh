#!/bin/sh
# Respaldo periódico de la base de datos (corre en el contenedor "backup").
# Formato custom de pg_dump (comprimido); se restaura con pg_restore (ver DEPLOY.md).
set -u

RETENCION_DIAS="${RETENCION_DIAS:-30}"
INTERVALO_SEG="${INTERVALO_SEG:-86400}"
mkdir -p /backups

while true; do
  archivo="/backups/fire_stock_$(date +%Y-%m-%d_%H%M).dump"
  if pg_dump --format=custom --file="$archivo.tmp"; then
    mv "$archivo.tmp" "$archivo"
    echo "$(date -Iseconds) Respaldo creado: $archivo"
  else
    rm -f "$archivo.tmp"
    echo "$(date -Iseconds) ERROR: falló el respaldo" >&2
  fi
  find /backups -name 'fire_stock_*.dump' -mtime +"$RETENCION_DIAS" -delete
  sleep "$INTERVALO_SEG"
done
