#!/bin/sh
# Import the LendLoop credentials and workflows into n8n, then publish the workflows.
# It runs on every start, but imports only when a file or a setting has changed, so
# edits made in the n8n editor survive a restart. Fixed ids mean that an import
# replaces the earlier copy instead of adding a second one.
set -eu

MARKER=/home/node/.n8n/lendloop-setup.sha256
CURRENT=$({ cat /lendloop/setup.sh /lendloop/workflows/*.json; printf '%s\n' "$N8N_WEBHOOK_SECRET" "$N8N_CALLBACK_SECRET" "$CONVEX_SITE_URL" "$SMTP_HOST" "$SMTP_PORT" "$SMTP_USER" "$SMTP_PASSWORD" "$SMTP_TLS"; } | sha256sum | cut -d' ' -f1)
if [ -f "$MARKER" ] && [ "$(cat "$MARKER")" = "$CURRENT" ]; then
  echo "LendLoop workflows are unchanged."
  exit 0
fi

# /secrets is kept in memory only.
node -e '
const fs = require("fs");
const e = process.env;
fs.writeFileSync("/secrets/credentials.json", JSON.stringify([
  { id: "lendloopWebhook1", name: "LendLoop webhook secret", type: "crypto", data: { hmacSecret: e.N8N_WEBHOOK_SECRET } },
  { id: "lendloopCallback", name: "LendLoop callback secret", type: "crypto", data: { hmacSecret: e.N8N_CALLBACK_SECRET } },
  { id: "lendloopSmtp0001", name: "LendLoop email", type: "smtp", data: { host: e.SMTP_HOST, port: Number(e.SMTP_PORT), user: e.SMTP_USER, password: e.SMTP_PASSWORD, secure: e.SMTP_TLS === "true", disableStartTls: e.SMTP_HOST === "mailbox" } },
]));
fs.mkdirSync("/tmp/workflows", { recursive: true });
for (const file of fs.readdirSync("/lendloop/workflows").filter((f) => f.endsWith(".json"))) {
  const text = fs.readFileSync("/lendloop/workflows/" + file, "utf8");
  fs.writeFileSync("/tmp/workflows/" + file, text.replaceAll("http://host.docker.internal:3211", e.CONVEX_SITE_URL));
}'

n8n import:credentials --input=/secrets/credentials.json
rm -f /secrets/credentials.json
n8n import:workflow --separate --input=/tmp/workflows
# Shared workflows first: n8n refuses to publish a workflow that calls an unpublished one.
for id in lendloopConvex01 lendloopSendMsg1 lendloopErrors01 lendloopNotify01 lendloopRemind01; do
  n8n publish:workflow --id="$id"
done
echo "$CURRENT" > "$MARKER"
echo "LendLoop workflows are ready."
