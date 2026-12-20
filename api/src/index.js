// Cloudflare Worker: Bug Bounty live stats for honorato-cyber.com.br
//
//   POST /api/bounty-stats         private, Bearer BOUNTY_STATS_TOKEN, JSON <= 4 KB, 1 req/min
//   GET  /api/bounty-stats/public  public, last payload + received_at (+ stale), cached 60 s
//
// Storage: one SQLite-backed Durable Object holds only the last payload. It is
// strongly consistent, so the 1 req/min limit is exact, and it fits the free plan
// (KV's free plan allows only 1,000 writes a day).

import { DurableObject } from "cloudflare:workers";
import { validate } from "./schema.js";

const MAX_BODY = 4096;
const RATE_WINDOW_MS = 60_000;
const STALE_AFTER_MS = 2 * 60 * 60_000;
const PUBLIC_MAX_AGE = 60;
const POST_PATH = "/api/bounty-stats";
const PUBLIC_PATH = "/api/bounty-stats/public";

const BASE_HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "x-content-type-options": "nosniff",
  "content-security-policy": "default-src 'none'; frame-ancestors 'none'",
  "referrer-policy": "no-referrer",
  "cross-origin-resource-policy": "cross-origin",
};

function json(body, status = 200, extra = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...BASE_HEADERS, "cache-control": "no-store", ...extra },
  });
}

// ---------- Auth (constant time) ----------

const enc = new TextEncoder();
async function sha256(s) {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(s)));
}

/** Compares SHA-256 digests with timingSafeEqual: equal length, so no length leak. */
export async function tokenMatches(provided, expected) {
  const [a, b] = await Promise.all([sha256(provided), sha256(expected)]);
  return crypto.subtle.timingSafeEqual(a, b);
}

async function isAuthorized(request, env) {
  const header = request.headers.get("authorization") || "";
  const m = /^Bearer ([\x21-\x7e]{1,512})$/.exec(header);
  // trim(): a secret piped in from PowerShell can carry a trailing CR/LF.
  return tokenMatches(m ? m[1] : "", env.BOUNTY_STATS_TOKEN.trim());
}

// ---------- Body (<= 4 KB, read with a hard cap) ----------

async function readCapped(request) {
  const declared = request.headers.get("content-length");
  if (declared !== null && !(Number(declared) <= MAX_BODY)) return { tooLarge: true };
  if (!request.body) return { text: "" };
  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BODY) { await reader.cancel(); return { tooLarge: true }; }
    chunks.push(value);
  }
  const buf = new Uint8Array(size);
  let off = 0;
  for (const c of chunks) { buf.set(c, off); off += c.byteLength; }
  try {
    return { text: new TextDecoder("utf-8", { fatal: true }).decode(buf) };
  } catch {
    return { badEncoding: true };
  }
}

// ---------- Handlers ----------

async function handlePost(request, env) {
  if (!env.BOUNTY_STATS_TOKEN || env.BOUNTY_STATS_TOKEN.trim().length < 32) {
    return json({ error: "server not configured" }, 503);
  }
  // Brake on unauthenticated guessing, per client IP (optional binding).
  if (!(await isAuthorized(request, env))) {
    if (env.AUTH_LIMITER) {
      const ip = request.headers.get("cf-connecting-ip") || "unknown";
      const { success } = await env.AUTH_LIMITER.limit({ key: ip });
      if (!success) return json({ error: "too many requests" }, 429, { "retry-after": "60" });
    }
    return json({ error: "unauthorized" }, 401, { "www-authenticate": 'Bearer realm="bounty-stats"' });
  }

  const ctype = (request.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
  let parsed = null;
  let failure = null;
  if (ctype !== "application/json") {
    failure = [415, { error: "content-type must be application/json" }];
  } else {
    const body = await readCapped(request);
    if (body.tooLarge) failure = [413, { error: `body larger than ${MAX_BODY} bytes` }];
    else if (body.badEncoding) failure = [400, { error: "body must be UTF-8" }];
    else {
      try { parsed = JSON.parse(body.text); } catch { failure = [400, { error: "invalid JSON" }]; }
    }
  }
  let value = null;
  if (!failure) {
    const res = validate(parsed);
    if (res.ok) value = res.value;
    else failure = [422, { error: "schema validation failed", details: res.errors }];
  }

  // Every authenticated request counts toward the 1 req/min limit, valid or not.
  const stub = env.BOUNTY_STORE.get(env.BOUNTY_STORE.idFromName("singleton"));
  const out = await stub.submit(value);
  if (out.limited) {
    return json({ error: "rate limited: 1 request per minute" }, 429, { "retry-after": String(out.retryAfter) });
  }
  if (failure) return json(failure[1], failure[0]);
  return json({ ok: true, received_at: out.received_at }, 200);
}

// The Cache API is a no-op on workers.dev, so the 60 s cache is kept per isolate
// (plus Cache-Control for browsers and any CDN in front).
let memo = { until: 0, status: 0, body: "" };

async function handlePublic(request, env) {
  const now = Date.now();
  if (now >= memo.until) {
    const stub = env.BOUNTY_STORE.get(env.BOUNTY_STORE.idFromName("singleton"));
    const rec = await stub.latest();
    let status = 200;
    let body;
    if (!rec) {
      status = 404;
      body = { error: "no data yet", stale: true };
    } else {
      body = { ...rec.payload, received_at: rec.received_at };
      if (now - Date.parse(rec.received_at) > STALE_AFTER_MS) body.stale = true;
    }
    memo = { until: now + PUBLIC_MAX_AGE * 1000, status, body: JSON.stringify(body) };
  }
  const age = Math.max(0, Math.ceil((memo.until - now) / 1000));
  const headers = { ...BASE_HEADERS, "cache-control": `public, max-age=${age}` };
  if (env.ALLOWED_ORIGIN) headers["access-control-allow-origin"] = env.ALLOWED_ORIGIN;
  return new Response(request.method === "HEAD" ? null : memo.body, { status: memo.status, headers });
}

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
    if (path === POST_PATH) {
      if (request.method !== "POST") return json({ error: "method not allowed" }, 405, { allow: "POST" });
      return handlePost(request, env);
    }
    if (path === PUBLIC_PATH) {
      if (request.method !== "GET" && request.method !== "HEAD") {
        return json({ error: "method not allowed" }, 405, { allow: "GET, HEAD" });
      }
      return handlePublic(request, env);
    }
    return json({ error: "not found" }, 404);
  },
};

// ---------- Storage ----------

export class BountyStore extends DurableObject {
  /** Atomic rate-limit check, then store the payload if there is one. */
  async submit(payload) {
    const now = Date.now();
    const last = (await this.ctx.storage.get("last_request_ms")) || 0;
    if (now - last < RATE_WINDOW_MS) {
      return { limited: true, retryAfter: Math.ceil((RATE_WINDOW_MS - (now - last)) / 1000) };
    }
    const received_at = new Date(now).toISOString();
    const entries = { last_request_ms: now };
    if (payload) entries.latest = { payload, received_at };
    await this.ctx.storage.put(entries);
    return { limited: false, received_at };
  }

  async latest() {
    return (await this.ctx.storage.get("latest")) || null;
  }
}
