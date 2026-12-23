// Bug Bounty live widget. Reads aggregated numbers from the public endpoint
// named in data-src and fills the static markup. No innerHTML, no eval, no
// third parties: it only sets textContent, hidden and SVG attributes, so it runs under
// a CSP of script-src 'self' and connect-src <API origin>.
(function () {
  "use strict";
  var root = document.getElementById("bounty");
  if (!root || !window.fetch) return;
  var src = root.getAttribute("data-src");
  var lang = document.documentElement.lang || "en";
  var nf = new Intl.NumberFormat(lang);
  var nf1 = new Intl.NumberFormat(lang, { maximumFractionDigits: 1 });
  var usd = new Intl.NumberFormat(lang, { style: "currency", currency: "USD", maximumFractionDigits: 0 });
  var rtf = window.Intl && Intl.RelativeTimeFormat ? new Intl.RelativeTimeFormat(lang, { numeric: "auto" }) : null;
  var SVG = "http://www.w3.org/2000/svg";
  var SEV = ["critical", "high", "medium", "low", "info"];
  var HL = (root.getAttribute("data-hist-labels") || "runs|findings|new assets").split("|");

  function el(key) { return root.querySelector('[data-bb="' + key + '"]'); }
  function set(key, text) {
    var nodes = root.querySelectorAll('[data-bb="' + key + '"]');
    for (var i = 0; i < nodes.length; i++) nodes[i].textContent = text;
  }
  function int(x) { return typeof x === "number" && isFinite(x) && x >= 0 ? x : 0; }

  function ago(iso) {
    var t = Date.parse(iso);
    if (isNaN(t)) return "—";
    var s = Math.round((t - Date.now()) / 1000);
    if (!rtf) return new Date(t).toLocaleString(lang);
    if (Math.abs(s) < 60) return rtf.format(s, "second");
    if (Math.abs(s) < 3600) return rtf.format(Math.round(s / 60), "minute");
    if (Math.abs(s) < 86400) return rtf.format(Math.round(s / 3600), "hour");
    return rtf.format(Math.round(s / 86400), "day");
  }

  function setState(online, receivedAt) {
    root.setAttribute("data-state", online ? "online" : "offline");
    set("status", root.getAttribute(online ? "data-online-label" : "data-offline-label"));
    set("updated", receivedAt ? ago(receivedAt) : "—");
  }

  function ring(pct) {
    var c = el("ring");
    if (!c) return;
    var len = 2 * Math.PI * 52; // r = 52
    c.setAttribute("stroke-dasharray", (len * pct).toFixed(1) + " " + len.toFixed(1));
  }

  function severityBar(f) {
    var g = el("sev-bar");
    if (!g) return;
    while (g.firstChild) g.removeChild(g.firstChild);
    var total = SEV.reduce(function (a, k) { return a + int(f[k]); }, 0);
    var x = 0;
    SEV.forEach(function (k) {
      var w = total ? (int(f[k]) / total) * 100 : 0;
      if (!w) return;
      var r = document.createElementNS(SVG, "rect");
      r.setAttribute("x", x.toFixed(2));
      r.setAttribute("y", "0");
      r.setAttribute("width", w.toFixed(2));
      r.setAttribute("height", "8");
      r.setAttribute("class", "sev-" + k);
      g.appendChild(r);
      x += w;
    });
  }

  function spark(history) {
    var g = el("spark");
    if (!g) return;
    while (g.firstChild) g.removeChild(g.firstChild);
    var days = (Array.isArray(history) ? history : []).slice(-14);
    var max = days.reduce(function (m, d) { return Math.max(m, int(d.runs)); }, 0) || 1;
    var maxF = days.reduce(function (m, d) { return Math.max(m, int(d.findings)); }, 0) || 1;
    var W = 280, H = 64, gap = 4, bw = (W - gap * 13) / 14;
    var pts = [];
    days.forEach(function (d, i) {
      var x = i * (bw + gap) + (14 - days.length) * (bw + gap);
      var h = Math.max(1, (int(d.runs) / max) * (H - 6));
      var r = document.createElementNS(SVG, "rect");
      r.setAttribute("x", x.toFixed(1));
      r.setAttribute("y", (H - h).toFixed(1));
      r.setAttribute("width", bw.toFixed(1));
      r.setAttribute("height", h.toFixed(1));
      r.setAttribute("class", "bar");
      var t = document.createElementNS(SVG, "title");
      t.textContent = d.d + " · " + nf.format(int(d.runs)) + " " + HL[0] + " · " + nf.format(int(d.findings)) + " " + HL[1] + " · " + nf.format(int(d.new_assets)) + " " + HL[2];
      r.appendChild(t);
      g.appendChild(r);
      pts.push((x + bw / 2).toFixed(1) + "," + (H - 2 - (int(d.findings) / maxF) * (H - 10)).toFixed(1));
    });
    if (pts.length > 1) {
      var p = document.createElementNS(SVG, "polyline");
      p.setAttribute("points", pts.join(" "));
      p.setAttribute("class", "line");
      g.appendChild(p);
    }
    var sum = function (k) { return days.reduce(function (a, d) { return a + int(d[k]); }, 0); };
    set("h-runs", nf.format(sum("runs")));
    set("h-findings", nf.format(sum("findings")));
    set("h-assets", nf.format(sum("new_assets")));
    if (days.length) set("h-range", days[0].d + " → " + days[days.length - 1].d);
  }

  function progress(pct) {
    var r = el("prog-bar");
    if (r) r.setAttribute("width", (pct * 100).toFixed(1));
  }

  // One square per program: scanned in 24 h, enabled but waiting, disabled.
  // Counts only, so no program is identified. Capped at 400 squares.
  function squares(total, enabled, covered) {
    var box = el("map");
    if (!box) return;
    var n = Math.min(total, 400);
    var on = Math.min(covered, n), wait = Math.min(Math.max(enabled - covered, 0), n - on);
    while (box.firstChild) box.removeChild(box.firstChild);
    var frag = document.createDocumentFragment();
    for (var i = 0; i < n; i++) {
      var q = document.createElement("i");
      q.className = i < on ? "on" : i < on + wait ? "wait" : "off";
      frag.appendChild(q);
    }
    box.appendChild(frag);
    set("m-on", nf.format(covered));
    set("m-wait", nf.format(Math.max(enabled - covered, 0)));
    set("m-off", nf.format(Math.max(total - enabled, 0)));
  }

  // Result cards start hidden in the markup and show once there is a result.
  function showIf(key, value) {
    var c = el(key);
    if (c) c.hidden = !(value > 0);
  }

  function render(d) {
    var p = d.programs || {}, r = d.runs || {}, f = d.findings || {}, rep = d.reports || {}, h = d.health || {};
    var pct = int(p.enabled) ? Math.min(1, int(p.covered_24h) / int(p.enabled)) : 0;
    ring(pct);
    progress(int(p.total) ? Math.min(1, int(p.enabled) / int(p.total)) : 0);
    squares(int(p.total), int(p.enabled), int(p.covered_24h));
    set("done", nf.format(Math.max(int(r.last_24h) - int(r.failed_24h), 0)));
    set("coverage", Math.round(pct * 100) + "%");
    set("covered", nf.format(int(p.covered_24h)));
    set("enabled", nf.format(int(p.enabled)));
    set("total", nf.format(int(p.total)));
    set("runs", nf.format(int(r.last_24h)));
    set("failed", nf.format(int(r.failed_24h)));
    set("hours", nf1.format(int(r.hours_used_24h)));
    SEV.forEach(function (k) { set(k, nf.format(int(f[k]))); });
    set("triage", nf.format(int(f.in_triage)));
    severityBar(f);
    set("accepted", nf.format(int(rep.accepted)));
    set("submitted", nf.format(int(rep.submitted)));
    set("duplicate", nf.format(int(rep.duplicate)));
    set("bounty", usd.format(int(rep.bounty_usd)));
    showIf("card-accepted", int(rep.accepted));
    showIf("card-bounty", int(rep.bounty_usd));
    set("services", nf.format(int(h.services_up)) + "/" + nf.format(int(h.services_total)));
    spark(d.history_14d);
  }

  function load() {
    fetch(src, { credentials: "omit", cache: "no-cache", referrerPolicy: "no-referrer" })
      .then(function (res) { return res.ok ? res.json() : Promise.reject(res.status); })
      .then(function (d) { render(d); setState(d.stale !== true, d.received_at); })
      .catch(function () { setState(false, null); });
  }

  load();
  setInterval(function () { if (!document.hidden) load(); }, 60000);
})();
