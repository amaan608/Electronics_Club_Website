import "server-only";

export function setting(name: string) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing server setting: ${name}`);
  return value;
}

export function secret() {
  const value = setting("BETTER_AUTH_SECRET");
  if (Buffer.byteLength(value) < 32)
    throw new Error("Configure an authentication secret of at least 32 bytes.");
  return value;
}

// The request header that carries the visitor's IP address. Vercel sets its own; behind a
// reverse proxy, TRUSTED_IP_HEADER names the header the proxy writes (e.g. x-real-ip).
// Only name a header the proxy always overwrites, or visitors could fake their address.
export function ipHeader() {
  if (process.env.VERCEL) return "x-vercel-forwarded-for";
  return process.env.TRUSTED_IP_HEADER?.trim().toLowerCase() || undefined;
}

export function origin() {
  const url = new URL(setting("BETTER_AUTH_URL"));
  if (process.env.VERCEL && url.protocol !== "https:")
    throw new Error("Configure an HTTPS application URL.");
  return url.origin;
}
