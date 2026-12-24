/** Create n8n/.env with random secrets and give Convex its two. Existing secrets are never replaced. */
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const FILE = "n8n/.env";
if (!existsSync(FILE)) {
  const secret = () => randomBytes(32).toString("hex");
  const text = readFileSync("n8n/.env.example", "utf8").replace(/^(N8N_(?:ENCRYPTION_KEY|WEBHOOK_SECRET|CALLBACK_SECRET))=$/gm, (_, name) => `${name}=${secret()}`);
  writeFileSync(FILE, text, { mode: 0o600 });
  console.log(`Created ${FILE}.`);
}
const env = Object.fromEntries([...readFileSync(FILE, "utf8").matchAll(/^([A-Z0-9_]+)=(.*)$/gm)].map(([, k, v]) => [k, v.trim()]));

const values = {
  N8N_WEBHOOK_SECRET: env.N8N_WEBHOOK_SECRET,
  N8N_CALLBACK_SECRET: env.N8N_CALLBACK_SECRET,
  N8N_WEBHOOK_URL: process.env.N8N_WEBHOOK_URL ?? "http://localhost:5678/webhook/lendloop/loan-events",
};
for (const [name, value] of Object.entries(values)) {
  // The value goes through stdin, so it does not appear in the process list.
  const run = spawnSync("npx", ["convex", "env", "set", name], { input: value, encoding: "utf8", shell: process.platform === "win32" });
  if (run.status !== 0) {
    console.error(`Could not set ${name} in Convex. Is "npx convex dev" running?\n${run.stderr}`);
    process.exit(1);
  }
  console.log(`Set ${name} in Convex.`);
}
