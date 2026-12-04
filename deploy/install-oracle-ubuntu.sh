#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# DocuForge — Instalador Automático para Oracle Cloud Always Free (Ubuntu 22/24)
# Compatível com instâncias ARM64 (Ampere A1) e AMD64 (E2.1.Micro)
# ==============================================================================

if [ "${EUID:-$(id -u)}" -ne 0 ]; then
  echo "Por favor, execute este script com sudo:"
  echo "  sudo bash deploy/install-oracle-ubuntu.sh"
  exit 1
fi

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
APP_USER="${SUDO_USER:-ubuntu}"
DATA_DIR="${APP_DIR}/data"
SERVICE_NAME="docuforge"

echo "============================================================"
echo "  DocuForge — Instalação na Oracle Cloud (Ubuntu)"
echo "  Pasta do projeto: ${APP_DIR}"
echo "  Usuário do sistema: ${APP_USER}"
echo "============================================================"
echo ""
read -r -p "Se você já tem um domínio apontado para este IP (ex: rh.suaempresa.com.br), digite agora (ou pressione Enter para usar apenas o IP): " DOMAIN_NAME

echo ""
echo "[1/7] Atualizando pacotes do Ubuntu e instalando utilitários..."
apt-get update -y
apt-get install -y curl ca-certificates gnupg build-essential python3 sqlite3 debian-keyring debian-archive-keyring apt-transport-https

echo ""
echo "[2/7] Instalando Node.js 22 LTS..."
if ! command -v node >/dev/null 2>&1 || [ "$(node -v | sed 's/v\([0-9]*\).*/\1/')" -lt 22 ]; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs
fi
echo "Node instalado: $(node -v) | npm: $(npm -v)"

echo ""
echo "[3/7] Instalando Caddy (servidor web + HTTPS automático)..."
if ! command -v caddy >/dev/null 2>&1; then
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | tee /etc/apt/sources.list.d/caddy-stable.list >/dev/null
  apt-get update -y
  apt-get install -y caddy
fi

echo ""
echo "[4/7] Instalando dependências do DocuForge e gerando build de produção..."
cd "${APP_DIR}"
mkdir -p "${DATA_DIR}/uploads"
chown -R "${APP_USER}:${APP_USER}" "${APP_DIR}"

sudo -u "${APP_USER}" npm install
sudo -u "${APP_USER}" npm run build

if [ ! -f "${APP_DIR}/.env" ]; then
  GENERATED_SECRET="$(openssl rand -hex 32)"
  cat > "${APP_DIR}/.env" <<EOF
NODE_ENV=production
PORT=3000
DATA_DIR="${DATA_DIR}"
SESSION_SECRET="${GENERATED_SECRET}"
# Opcional: deixe vazio para criar o Administrador diretamente na tela do navegador no primeiro acesso.
ADMIN_EMAIL=
ADMIN_PASSWORD=
EOF
  chown "${APP_USER}:${APP_USER}" "${APP_DIR}/.env"
  chmod 600 "${APP_DIR}/.env"
  echo "Arquivo .env criado com chave de sessão aleatória."
else
  echo "Arquivo .env já existe — mantendo configurações atuais."
fi

echo ""
echo "[5/7] Configurando serviço automático (systemd)..."
cat > "/etc/systemd/system/${SERVICE_NAME}.service" <<EOF
[Unit]
Description=DocuForge - Gestao Documental e Dossie de Colaboradores
After=network.target

[Service]
Type=simple
User=${APP_USER}
WorkingDirectory=${APP_DIR}
EnvironmentFile=${APP_DIR}/.env
Environment=NODE_ENV=production
ExecStart=$(command -v node) ${APP_DIR}/server.ts
Restart=always
RestartSec=5
StandardOutput=journal
StandardError=journal

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
systemctl enable "${SERVICE_NAME}"
systemctl restart "${SERVICE_NAME}"

echo ""
echo "[6/7] Configurando Caddy e liberando portas 80 e 443 no firewall da VM..."
if [ -n "${DOMAIN_NAME}" ]; then
  cat > /etc/caddy/Caddyfile <<EOF
${DOMAIN_NAME} {
  encode gzip
  reverse_proxy 127.0.0.1:3000
}
EOF
else
  cat > /etc/caddy/Caddyfile <<EOF
:80 {
  encode gzip
  reverse_proxy 127.0.0.1:3000
}
EOF
fi

systemctl enable caddy
systemctl restart caddy

# Oracle Cloud Ubuntu images use iptables by default; allow HTTP/HTTPS cleanly
iptables -I INPUT 6 -m state --state NEW -p tcp --dport 80 -j ACCEPT 2>/dev/null || true
iptables -I INPUT 6 -m state --state NEW -p tcp --dport 443 -j ACCEPT 2>/dev/null || true
if command -v netfilter-persistent >/dev/null 2>&1; then
  netfilter-persistent save || true
fi
if command -v ufw >/dev/null 2>&1 && ufw status | grep -q "Status: active"; then
  ufw allow 80/tcp || true
  ufw allow 443/tcp || true
fi

echo ""
echo "[7/7] Configurando backup diário automático às 03:00..."
chmod +x "${APP_DIR}/deploy/backup-data.sh"
CRON_LINE="0 3 * * * DATA_DIR=${DATA_DIR} ${APP_DIR}/deploy/backup-data.sh >/var/log/docuforge-backup.log 2>&1"
(crontab -l 2>/dev/null | grep -v "docuforge-backup.log"; echo "${CRON_LINE}") | crontab -

PUBLIC_IP="$(curl -fsS --max-time 5 https://ifconfig.me 2>/dev/null || echo 'SEU_IP_PUBLICO')"

echo ""
echo "============================================================"
echo "  Instalação concluída com sucesso!"
echo "============================================================"
if [ -n "${DOMAIN_NAME}" ]; then
  echo "  Acesse seu sistema em: https://${DOMAIN_NAME}"
else
  echo "  Acesse seu sistema em: http://${PUBLIC_IP}"
  echo "  (Quando tiver um domínio, edite /etc/caddy/Caddyfile para ativar HTTPS automático)"
fi
echo ""
echo "  No primeiro acesso, crie seu usuário Administrador na tela inicial."
echo "  Para verificar o status do serviço: sudo systemctl status ${SERVICE_NAME}"
echo "  Para ver logs em tempo real:        sudo journalctl -u ${SERVICE_NAME} -f"
echo "============================================================"
