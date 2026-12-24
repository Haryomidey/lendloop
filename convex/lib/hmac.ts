/** HMAC-SHA256 signing shared by both directions of the n8n integration. Uses Web Crypto only. */
const encoder = new TextEncoder();

/** Signatures older than this are refused, which limits how long a captured request is useful. */
export const MAX_AGE_MS = 5 * 60_000;

const importKey = (secret: string, usage: "sign" | "verify") =>
  crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, [usage]);

export async function sign(secret: string, message: string): Promise<string> {
  const mac = await crypto.subtle.sign("HMAC", await importKey(secret, "sign"), encoder.encode(message));
  return [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function verify(secret: string, message: string, signature: string): Promise<boolean> {
  if (!/^[0-9a-f]{64}$/.test(signature)) return false;
  const bytes = Uint8Array.from(signature.match(/../g)!, (h) => parseInt(h, 16));
  // subtle.verify compares in constant time.
  return crypto.subtle.verify("HMAC", await importKey(secret, "verify"), bytes, encoder.encode(message));
}

export function isFresh(timestamp: string, now = Date.now()): boolean {
  return /^\d{13}$/.test(timestamp) && Math.abs(now - Number(timestamp)) <= MAX_AGE_MS;
}

/** What n8n signs when it calls Convex. Covering the method and path stops a signature being reused elsewhere. */
export const requestMessage = (timestamp: string, method: string, path: string, body: string) => `${timestamp}.${method}.${path}.${body}`;

/** What Convex signs when it calls the n8n webhook. */
export const webhookMessage = (timestamp: string, body: string) => `${timestamp}.${body}`;
