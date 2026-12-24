#!/bin/sh
# Start a hosted n8n: import what has changed, forget the secrets, then run.
set -eu

# On a public address, the first visitor to a new n8n could make themselves its owner.
if [ "${N8N_INSTANCE_OWNER_MANAGED_BY_ENV:-}" != true ] || [ -z "${N8N_INSTANCE_OWNER_EMAIL:-}" ] || [ -z "${N8N_INSTANCE_OWNER_PASSWORD_HASH:-}" ]; then
  echo "Set N8N_INSTANCE_OWNER_MANAGED_BY_ENV=true, N8N_INSTANCE_OWNER_EMAIL and N8N_INSTANCE_OWNER_PASSWORD_HASH." >&2
  exit 1
fi
: "${N8N_ENCRYPTION_KEY:?}" "${N8N_WEBHOOK_SECRET:?}" "${N8N_CALLBACK_SECRET:?}" "${CONVEX_SITE_URL:?}" "${EMAIL_FROM:?}" "${OPERATOR_EMAIL:?}"
[ -n "${RESEND_API_KEY:-}${SMTP_HOST:-}" ] || { echo "Set RESEND_API_KEY, or SMTP_HOST and SMTP_PORT." >&2; exit 1; }
export SMTP_HOST="${SMTP_HOST:-}" SMTP_PORT="${SMTP_PORT:-465}" SMTP_USER="${SMTP_USER:-}" SMTP_PASSWORD="${SMTP_PASSWORD:-}" SMTP_TLS="${SMTP_TLS:-true}"

# In memory only.
export SECRETS_DIR=/dev/shm/lendloop
(umask 077 && mkdir -p "$SECRETS_DIR")
sh /lendloop/setup.sh

# n8n keeps these as encrypted credentials now.
unset N8N_WEBHOOK_SECRET N8N_CALLBACK_SECRET SMTP_USER SMTP_PASSWORD RESEND_API_KEY
export N8N_PORT="${PORT:-5678}"
exec /docker-entrypoint.sh
