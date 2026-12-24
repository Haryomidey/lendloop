#!/bin/sh
# Import the LendLoop credentials and workflows into n8n, then publish the workflows.
# It runs on every start, but imports only when a file or a setting has changed, so
# edits made in the n8n editor survive a restart. Fixed ids mean that an import
# replaces the earlier copy instead of adding a second one.
set -eu

MARKER=/home/node/.n8n/lendloop-setup.sha256
CURRENT=$({ cat /lendloop/setup.sh /lendloop/workflows/*.json; printf '%s\n' "$N8N_WEBHOOK_SECRET" "$N8N_CALLBACK_SECRET" "$CONVEX_SITE_URL" "$SMTP_HOST" "$SMTP_PORT" "$SMTP_USER" "$SMTP_PASSWORD" "$SMTP_TLS" "$EMAIL_FROM" "$OPERATOR_EMAIL" "${RESEND_API_KEY:-}"; } | sha256sum | cut -d' ' -f1)
if [ -f "$MARKER" ] && [ "$(cat "$MARKER")" = "$CURRENT" ]; then
  echo "LendLoop workflows are unchanged."
  exit 0
fi

# Kept in memory only.
export SECRETS_DIR="${SECRETS_DIR:-/secrets}"
node -e '
const fs = require("fs");
const e = process.env;
fs.writeFileSync(e.SECRETS_DIR + "/credentials.json", JSON.stringify([
  { id: "lendloopWebhook1", name: "LendLoop webhook secret", type: "crypto", data: { hmacSecret: e.N8N_WEBHOOK_SECRET } },
  { id: "lendloopCallback", name: "LendLoop callback secret", type: "crypto", data: { hmacSecret: e.N8N_CALLBACK_SECRET } },
  { id: "lendloopSmtp0001", name: "LendLoop email", type: "smtp", data: { host: e.SMTP_HOST, port: Number(e.SMTP_PORT), user: e.SMTP_USER, password: e.SMTP_PASSWORD, secure: e.SMTP_TLS === "true", disableStartTls: e.SMTP_HOST === "mailbox" } },
  ...(e.RESEND_API_KEY ? [{ id: "lendloopResend01", name: "LendLoop Resend key", type: "httpHeaderAuth", data: { name: "Authorization", value: "Bearer " + e.RESEND_API_KEY } }] : []),
]));

// Many hosts block SMTP. With a Resend key, the email nodes call its HTTPS API instead. The
// idempotency key means that a message sent again after a lost answer is still delivered once.
const viaResend = (node) => {
  if (!e.RESEND_API_KEY || node.type !== "n8n-nodes-base.emailSend") return node;
  const { fromEmail, toEmail, subject, text } = node.parameters;
  const key = toEmail.startsWith("=") ? toEmail.replace("json.to", "json.key") : "=failure-{{ $json.executionId }}";
  const pairs = (o) => ({ parameters: Object.entries(o).map(([name, value]) => ({ name, value })) });
  return {
    ...node, type: "n8n-nodes-base.httpRequest", typeVersion: 4.2,
    credentials: { httpHeaderAuth: { id: "lendloopResend01", name: "LendLoop Resend key" } },
    parameters: {
      method: "POST", url: e.RESEND_API_URL || "https://api.resend.com/emails", authentication: "genericCredentialType", genericAuthType: "httpHeaderAuth",
      sendHeaders: true, headerParameters: pairs({ "Idempotency-Key": key }),
      sendBody: true, contentType: "json", specifyBody: "keypair", bodyParameters: pairs({ from: fromEmail, to: toEmail, subject, text }),
      options: { timeout: 15000 },
    },
  };
};
// Escaped, because the values go inside JSON strings.
const values = { "http://host.docker.internal:3211": e.CONVEX_SITE_URL, "LendLoop <hello@lendloop.example>": e.EMAIL_FROM, "operator@lendloop.example": e.OPERATOR_EMAIL };
const fill = (text) => Object.entries(values).reduce((t, [from, to]) => t.replaceAll(from, JSON.stringify(to).slice(1, -1)), text);
fs.mkdirSync("/tmp/workflows", { recursive: true });
for (const file of fs.readdirSync("/lendloop/workflows").filter((f) => f.endsWith(".json"))) {
  const workflow = JSON.parse(fill(fs.readFileSync("/lendloop/workflows/" + file, "utf8")));
  workflow.nodes = workflow.nodes.map(viaResend);
  fs.writeFileSync("/tmp/workflows/" + file, JSON.stringify(workflow));
}'

n8n import:credentials --input="$SECRETS_DIR/credentials.json"
rm -f "$SECRETS_DIR/credentials.json"
n8n import:workflow --separate --input=/tmp/workflows
# Shared workflows first: n8n refuses to publish a workflow that calls an unpublished one.
for id in lendloopConvex01 lendloopSendMsg1 lendloopErrors01 lendloopNotify01 lendloopRemind01; do
  n8n publish:workflow --id="$id"
done
echo "$CURRENT" > "$MARKER"
echo "LendLoop workflows are ready."
