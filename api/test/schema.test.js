import test from "node:test";
import assert from "node:assert/strict";
import { validate } from "../src/schema.js";
import { sample } from "./fixture.js";

test("accepts a valid payload", () => {
  const r = validate(sample());
  assert.equal(r.ok, true, JSON.stringify(r.errors));
  assert.equal(JSON.stringify(r.value).length < 4096, true);
});

test("rejects extra top-level and nested fields", () => {
  assert.equal(validate(sample({ target: "x.com" })).ok, false);
  const p = sample(); p.programs.names = ["a"];
  assert.match(validate(p).errors.join(), /programs\.names: unexpected/);
  const q = sample(); q.history_14d[0].host = "a";
  assert.equal(validate(q).ok, false);
});

test("rejects missing fields, wrong types and bad numbers", () => {
  const p = sample(); delete p.health;
  assert.match(validate(p).errors.join(), /health: required/);
  for (const bad of [-1, 1.5, "3", null, 1e12]) {
    const x = sample(); x.findings.high = bad;
    assert.equal(validate(x).ok, false, String(bad));
  }
  const y = sample(); y.reports.bounty_usd = Infinity;
  assert.equal(validate(y).ok, false);
  assert.equal(validate(sample({ v: 2 })).ok, false);
  assert.equal(validate([]).ok, false);
});

test("checks dates", () => {
  assert.equal(validate(sample({ generated_at: "yesterday" })).ok, false);
  assert.equal(validate(sample({ generated_at: new Date(Date.now() + 3600e3).toISOString() })).ok, false);
  const p = sample(); p.history_14d[0].d = "2026-02-30";
  assert.equal(validate(p).ok, false);
  const q = sample(); q.history_14d[1].d = q.history_14d[0].d;
  assert.match(validate(q).errors.join(), /duplicate/);
  const r = sample(); r.history_14d.push({ d: "2027-01-01", runs: 1, new_assets: 0, findings: 0 });
  assert.equal(validate(r).ok, false); // 15 days
});

test("rejects impossible combinations", () => {
  const p = sample(); p.programs.enabled = 50;
  assert.equal(validate(p).ok, false);
  const q = sample(); q.health.services_up = 9;
  assert.equal(validate(q).ok, false);
});

test("sorts history by day", () => {
  const p = sample(); p.history_14d.reverse();
  const r = validate(p);
  assert.equal(r.value.history_14d[0].d < r.value.history_14d[13].d, true);
});
