// Admin session helpers. Uses Web Crypto only, so it runs in both
// middleware (edge runtime) and route handlers (node runtime).

export const ADMIN_COOKIE = "qwx_admin_session";
export const ADMIN_SESSION_MAX_AGE = 60 * 60 * 12; // 12 hours

function getSecret(): string | null {
  const explicit = process.env.ADMIN_SESSION_SECRET;
  if (explicit) return explicit;
  // Fall back to a secret derived from the credentials, so changing the
  // password also invalidates every existing session.
  const email = process.env.ADMIN_EMAIL;
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !password) return null;
  return `qwx-admin:${email}:${password}`;
}

const encoder = new TextEncoder();

function toHex(buf: ArrayBuffer): string {
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function hmac(secret: string, data: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  return toHex(await crypto.subtle.sign("HMAC", key, encoder.encode(data)));
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Compare submitted credentials against ADMIN_EMAIL / ADMIN_PASSWORD. */
export async function checkAdminCredentials(
  email: string,
  password: string
): Promise<boolean> {
  const expectedEmail = process.env.ADMIN_EMAIL;
  const expectedPassword = process.env.ADMIN_PASSWORD;
  if (!expectedEmail || !expectedPassword) return false;

  // Hash both sides so the comparison is constant-length.
  const [a, b, c, d] = await Promise.all([
    hmac("cmp", email.trim().toLowerCase()),
    hmac("cmp", expectedEmail.trim().toLowerCase()),
    hmac("cmp", password),
    hmac("cmp", expectedPassword),
  ]);
  const emailOk = safeEqual(a, b);
  const passwordOk = safeEqual(c, d);
  return emailOk && passwordOk;
}

/** Create a signed session token: "<expiresAtSeconds>.<signature>". */
export async function createAdminSession(): Promise<string | null> {
  const secret = getSecret();
  if (!secret) return null;
  const exp = Math.floor(Date.now() / 1000) + ADMIN_SESSION_MAX_AGE;
  const sig = await hmac(secret, `admin-session:${exp}`);
  return `${exp}.${sig}`;
}

/** Verify a session token from the cookie. */
export async function verifyAdminSession(
  token: string | undefined | null
): Promise<boolean> {
  if (!token) return false;
  const secret = getSecret();
  if (!secret) return false;

  const [expStr, sig] = token.split(".");
  const exp = Number(expStr);
  if (!expStr || !sig || !Number.isFinite(exp)) return false;
  if (exp < Math.floor(Date.now() / 1000)) return false;

  const expected = await hmac(secret, `admin-session:${exp}`);
  return safeEqual(sig, expected);
}
