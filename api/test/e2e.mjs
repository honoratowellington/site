// Run against `wrangler dev`: BASE=http://127.0.0.1:8787 TOKEN=... node test/e2e.mjs
import assert from "node:assert/strict";
import { sample } from "./fixture.js";
const BASE = process.env.BASE || "http://127.0.0.1:8787";
const TOKEN = process.env.TOKEN;
const post = (body, headers = {}) => fetch(`${BASE}/api/bounty-stats`, {
  method: "POST", body: typeof body === "string" ? body : JSON.stringify(body),
  headers: { "content-type": "application/json", authorization: `Bearer ${TOKEN}`, ...headers },
});
const check = async (name, res, status) => {
  const text = await res.text();
  assert.equal(res.status, status, `${name}: ${res.status} ${text}`);
  console.log(`ok  ${status}  ${name}`);
  return text;
};

await check("no token", await post(sample(), { authorization: "" }), 401);
await check("wrong token", await post(sample(), { authorization: "Bearer " + "x".repeat(44) }), 401);
await check("basic auth", await post(sample(), { authorization: "Basic abc" }), 401);
await check("GET on POST path", await fetch(`${BASE}/api/bounty-stats`), 405);
await check("public before data", await fetch(`${BASE}/api/bounty-stats/public`), 404);
await check("too large (unauth first)", await post("x".repeat(5000), { authorization: "" }), 401);
await check("too large", await post("{" + " ".repeat(5000) + "}"), 413);
await check("rate limited after a counted request", await post(sample()), 429);
console.log("    waiting 61 s for the rate-limit window…");
await new Promise((r) => setTimeout(r, 61_000));
await check("extra field", await post(sample({ target: "evil.com" })), 422);
await new Promise((r) => setTimeout(r, 61_000));
const okText = await check("valid payload", await post(sample()), 200);
assert.match(okText, /received_at/);
const again = await post(sample());
assert.ok(again.headers.get("retry-after"));
await check("second within a minute", again, 429);
console.log("    waiting 61 s for the public cache…");
await new Promise((r) => setTimeout(r, 61_000));
const pub = await fetch(`${BASE}/api/bounty-stats/public`);
const body = JSON.parse(await check("public", pub, 200));
assert.equal(body.programs.total, 42);
assert.ok(body.received_at);
assert.equal(body.stale, undefined);
assert.match(pub.headers.get("cache-control"), /public, max-age=\d+/);
assert.equal(pub.headers.get("access-control-allow-origin"), "https://honorato-cyber.com.br");
console.log("all e2e checks passed");
