#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# DocuForge — Script de Backup Seguro (SQLite + Anexos dos Colaboradores)
# Mantém automaticamente os últimos 14 dias em /var/backups/docuforge
# ==============================================================================

DATA_DIR="${DATA_DIR:-/home/ubuntu/docuforge/data}"
BACKUP_ROOT="${BACKUP_ROOT:-/var/backups/docuforge}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"

TIMESTAMP="$(date +%Y%m%d_%H%M%S)"
WORK_DIR="$(mktemp -d)"
ARCHIVE_PATH="${BACKUP_ROOT}/docuforge_backup_${TIMESTAMP}.tar.gz"

mkdir -p "${BACKUP_ROOT}"

cleanup() {
  rm -rf "${WORK_DIR}"
}
trap cleanup EXIT

DB_FILE="${DATA_DIR}/docuforge.db"
UPLOADS_DIR="${DATA_DIR}/uploads"

if [ -f "${DB_FILE}" ]; then
  sqlite3 "${DB_FILE}" ".backup '${WORK_DIR}/docuforge.db'"
else
  echo "[Aviso] Banco de dados não encontrado em ${DB_FILE}."
fi

if [ -d "${UPLOADS_DIR}" ]; then
  cp -a "${UPLOADS_DIR}" "${WORK_DIR}/uploads"
fi

tar -czf "${ARCHIVE_PATH}" -C "${WORK_DIR}" .
chmod 600 "${ARCHIVE_PATH}"

# Remove backups mais antigos que RETENTION_DAYS
find "${BACKUP_ROOT}" -type f -name "docuforge_backup_*.tar.gz" -mtime +"${RETENTION_DAYS}" -delete

echo "[$(date -Iseconds)] Backup concluído com sucesso: ${ARCHIVE_PATH}"
