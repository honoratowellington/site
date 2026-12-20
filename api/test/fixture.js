export function sample(over = {}) {
  const days = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date(Date.UTC(2026, 11, 20 - i)).toISOString().slice(0, 10);
    days.push({ d, runs: 20 + (i % 5) * 3, new_assets: i % 4, findings: i % 3 });
  }
  return {
    v: 1,
    generated_at: new Date().toISOString(),
    programs: { total: 42, enabled: 30, covered_24h: 24 },
    runs: { last_24h: 96, failed_24h: 3, hours_used_24h: 18.5 },
    findings: { critical: 1, high: 4, medium: 11, low: 23, info: 57, in_triage: 6 },
    reports: { submitted: 19, accepted: 7, duplicate: 5, bounty_usd: 4250 },
    health: { services_up: 7, services_total: 8 },
    history_14d: days,
    ...over,
  };
}
