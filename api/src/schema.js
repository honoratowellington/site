// Strict validator for the bounty-stats payload (v1).
// Only aggregated numbers are accepted: no strings other than the two dates,
// so no target, hostname or program name can ever be stored or published.

const MAX_INT = 1_000_000_000;
const MAX_NUM = 1_000_000_000_000;
const ISO_DATETIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,9})?)?(?:Z|[+-]\d{2}:?\d{2})$/;
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

const SHAPE = {
  programs: { total: "int", enabled: "int", covered_24h: "int" },
  runs: { last_24h: "int", failed_24h: "int", hours_used_24h: "num" },
  findings: { critical: "int", high: "int", medium: "int", low: "int", info: "int", in_triage: "int" },
  reports: { submitted: "int", accepted: "int", duplicate: "int", bounty_usd: "num" },
  health: { services_up: "int", services_total: "int" },
};
const TOP_KEYS = ["v", "generated_at", ...Object.keys(SHAPE), "history_14d"];
const DAY_KEYS = { d: "day", runs: "int", new_assets: "int", findings: "int" };

const isObj = (x) => x !== null && typeof x === "object" && !Array.isArray(x);

function exactKeys(obj, keys, path, errors) {
  for (const k of Object.keys(obj)) if (!keys.includes(k)) errors.push(`${path}${k}: unexpected field`);
  for (const k of keys) if (!Object.prototype.hasOwnProperty.call(obj, k)) errors.push(`${path}${k}: required`);
}

function checkValue(v, type, path, errors) {
  if (type === "int") {
    if (!Number.isSafeInteger(v) || v < 0 || v > MAX_INT) errors.push(`${path}: must be an integer 0..${MAX_INT}`);
  } else if (type === "num") {
    if (typeof v !== "number" || !Number.isFinite(v) || v < 0 || v > MAX_NUM) errors.push(`${path}: must be a number 0..${MAX_NUM}`);
  } else if (type === "day") {
    if (typeof v !== "string" || !ISO_DAY.test(v) || Number.isNaN(Date.parse(`${v}T00:00:00Z`)) ||
        new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) !== v) errors.push(`${path}: must be YYYY-MM-DD`);
  }
}

/** Returns { ok: true, value } or { ok: false, errors: string[] }. */
export function validate(p, now = Date.now()) {
  const errors = [];
  if (!isObj(p)) return { ok: false, errors: ["body must be a JSON object"] };
  exactKeys(p, TOP_KEYS, "", errors);

  if ("v" in p && p.v !== 1) errors.push("v: must be 1");

  if ("generated_at" in p) {
    const g = p.generated_at;
    const t = typeof g === "string" && g.length <= 40 && ISO_DATETIME.test(g) ? Date.parse(g) : NaN;
    if (Number.isNaN(t)) errors.push("generated_at: must be an ISO 8601 date-time");
    else if (t > now + 5 * 60_000) errors.push("generated_at: is in the future");
  }

  for (const [group, fields] of Object.entries(SHAPE)) {
    if (!(group in p)) continue;
    const obj = p[group];
    if (!isObj(obj)) { errors.push(`${group}: must be an object`); continue; }
    exactKeys(obj, Object.keys(fields), `${group}.`, errors);
    for (const [k, type] of Object.entries(fields)) if (k in obj) checkValue(obj[k], type, `${group}.${k}`, errors);
  }

  if ("history_14d" in p) {
    const h = p.history_14d;
    if (!Array.isArray(h) || h.length > 14) errors.push("history_14d: must be an array of at most 14 days");
    else {
      const seen = new Set();
      h.forEach((day, i) => {
        const path = `history_14d[${i}]`;
        if (!isObj(day)) { errors.push(`${path}: must be an object`); return; }
        exactKeys(day, Object.keys(DAY_KEYS), `${path}.`, errors);
        for (const [k, type] of Object.entries(DAY_KEYS)) if (k in day) checkValue(day[k], type, `${path}.${k}`, errors);
        if (seen.has(day.d)) errors.push(`${path}.d: duplicate day`);
        seen.add(day.d);
      });
    }
  }

  if (errors.length) return { ok: false, errors: errors.slice(0, 20) };

  // Cross-field sanity, so the public widget never shows impossible numbers.
  const { programs: pr, runs: r, reports: rep, health: he } = p;
  if (pr.enabled > pr.total) errors.push("programs.enabled: greater than total");
  if (pr.covered_24h > pr.enabled) errors.push("programs.covered_24h: greater than enabled");
  if (r.failed_24h > r.last_24h) errors.push("runs.failed_24h: greater than last_24h");
  if (rep.accepted > rep.submitted) errors.push("reports.accepted: greater than submitted");
  if (rep.duplicate > rep.submitted) errors.push("reports.duplicate: greater than submitted");
  if (he.services_up > he.services_total) errors.push("health.services_up: greater than services_total");
  if (errors.length) return { ok: false, errors };

  // Rebuild the object from the known keys only (fixed order, sorted history).
  const value = { v: 1, generated_at: p.generated_at };
  for (const [group, fields] of Object.entries(SHAPE)) {
    value[group] = {};
    for (const k of Object.keys(fields)) value[group][k] = p[group][k];
  }
  value.history_14d = p.history_14d
    .map(({ d, runs, new_assets, findings }) => ({ d, runs, new_assets, findings }))
    .sort((a, b) => (a.d < b.d ? -1 : 1));
  return { ok: true, value };
}
