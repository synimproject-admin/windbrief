// Data tab: wind capacity, output, plans and costs for every country, from open statistics (scripts/stats.mjs).
const SVGNS = "http://www.w3.org/2000/svg";
const el = (tag, attrs = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) { if (v == null || v === false) continue; if (k.startsWith("on")) n.addEventListener(k.slice(2), v); else if (k === "class") n.className = v; else n.setAttribute(k, v === true ? "" : v); }
  for (const c of kids.flat(3)) if (c != null && c !== false) n.append(c.nodeType ? c : document.createTextNode(c));
  return n;
};
const s = (tag, attrs = {}, ...kids) => { const n = document.createElementNS(SVGNS, tag); for (const [k, v] of Object.entries(attrs)) if (v != null) n.setAttribute(k, v); for (const c of kids.flat(3)) if (c != null) n.append(c.nodeType ? c : document.createTextNode(c)); return n; };
const nf = (d) => new Intl.NumberFormat("en-GB", { signDisplay: "negative", minimumFractionDigits: d, maximumFractionDigits: d });
const N = [nf(0), nf(1), nf(2)];
const auto = (v) => (v == null || !isFinite(v) ? "n/a" : N[Math.abs(v) >= 100 ? 0 : Math.abs(v) >= 10 ? 1 : 2].format(v));
const signed = (v, f = auto) => (v == null || !isFinite(v) ? "n/a" : (v > 0 && /[1-9]/.test(f(v)) ? "+" : "") + f(v));
const pct = (v) => (v == null || !isFinite(v) ? "n/a" : N[1].format(v) + "%");
const REGIONS = ["Europe", "Asia-Pacific", "North America", "Latin America", "Middle East & Africa"];
const GROUPS = ["EU", "G20", "OECD"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const METRICS = {
  gw: { label: "Installed", unit: "GW", title: "Installed capacity", about: "at year end", f: auto, v: (a) => a.gw },
  add: { label: "Added", unit: "GW", title: "Net capacity added", about: "during the year, after retirements", f: signed, v: (a) => a.add },
  twh: { label: "Output", unit: "TWh", title: "Wind generation", about: "over the year, onshore and offshore together", f: auto, v: (a) => a.twh, all: true },
  sh: { label: "Share", unit: "%", title: "Wind share of electricity generated", about: "over the year", f: pct, v: (a) => a.sh, all: true },
  cf: { label: "Capacity factor", unit: "%", title: "Average capacity factor", about: "output against capacity at mid-year, calculated here", f: pct, v: (a) => a.cf, all: true },
  pipe: { label: "Pipeline", unit: "GW", title: "Projects in the pipeline", about: "under construction, pre-construction and announced", f: auto, v: (a) => a.pipe && a.pipe[0] + a.pipe[1] + a.pipe[2], all: true, now: true },
  gap: { label: "Gap to 2030", unit: "GW", title: "Capacity still to build for the 2030 target", about: "2030 target less capacity at the latest year end", f: auto, v: (a) => a.gap, all: true, now: true },
};

// Figures that are quoted by hand, each from a public page of the body that publishes it.
const CHECK = { year: 2025, rows: [["World", 1299.2], ["China", 640.5], ["United States", 161.2], ["Germany", 77.7], ["India", 54.5], ["Brazil", 36.0], ["Spain", 33.2], ["United Kingdom", 32.9]] };
const SPAIN = { year: 2025, total: 32.91, rows: [["Castile and León", 7.640], ["Aragon", 6.106], ["Castile-La Mancha", 4.928], ["Galicia", 3.874], ["Andalusia", 3.680]] };

let D = null, W = null, root = null, ctx = null, tip = null, ro = null, lastW = 0;
const DEFAULT = { group: "World", country: "", tech: "all", year: null, metric: "gw", sort: "gw", dir: -1, cmp: ["Spain", "Germany", "United Kingdom", "Brazil"], cmpMetric: "sh", rows: 15 };
let st = { ...DEFAULT };

// ---------- figures ----------
const cap = (c, i, tech = st.tech) => (tech === "on" ? c.on[i] : tech === "off" ? c.off[i] : c.on[i] + c.off[i]);
function figures(c, year = st.year, tech = st.tech) {
  const i = year - D.y0, L = D.last - D.y0, gw = cap(c, i, tech), prev = i ? cap(c, i - 1, tech) : null, all = cap(c, i, "all"), allPrev = i ? cap(c, i - 1, "all") : null;
  const mid = allPrev == null ? null : (all + allPrev) / 2, twh = c.twh[i];
  // Above 55% for a whole country the two sources are not counting the same wind farms.
  const cfRaw = twh != null && mid >= 0.05 ? (twh * 1000) / (mid * 8.76) / 10 : null;
  return { gw, on: c.on[i], off: c.off[i], add: prev == null ? null : gw - prev, grow: prev ? (gw / prev - 1) * 100 : null, twh, sh: c.sh[i],
    cf: cfRaw > 55 ? null : cfRaw, pipe: c.pipe, t30: c.t30, gap: c.t30 == null ? null : Math.max(0, c.t30 - cap(c, L, "all")), done: c.t30 ? (cap(c, L, "all") / c.t30) * 100 : null };
}
const inGroup = (c) => st.group === "World" || c.r === st.group || c.g.includes(st.group);
function total(list, name) {
  if (name === "World") return D.world;
  const n = D.last - D.y0 + 1, add = (f) => Array.from({ length: n }, (_, i) => list.reduce((a, c) => a + (f(c, i) ?? 0), 0));
  const twh = add((c, i) => c.twh[i]), mix = add((c, i) => (c.twh[i] != null && c.sh[i] ? c.twh[i] / c.sh[i] * 100 : 0));
  // A share is only quoted for a group when the countries behind it hold nearly all of its wind.
  const known = add((c, i) => (c.sh[i] ? c.on[i] + c.off[i] : 0)), on = add((c, i) => c.on[i]), off = add((c, i) => c.off[i]);
  const ok = (i) => known[i] > 0.97 * (on[i] + off[i]);
  const own = D.groups?.[name];
  return { n: name, on, off, twh: own ? own.twh : twh.map((v, i) => (ok(i) ? v : null)), sh: own ? own.sh : twh.map((v, i) => (ok(i) && mix[i] ? v / mix[i] * 100 : null)), t30: null, pipe: [0, 1, 2].map((k) => list.reduce((a, c) => a + (c.pipe?.[k] ?? 0), 0)) };
}
const byName = (n) => (n === "World" ? D.world : D.countries.find((c) => c.n === n));
const subject = () => (st.country ? byName(st.country) : total(D.countries.filter(inGroup), st.group));

// ---------- tooltip ----------
function showTip(e, head, rows) {
  tip.replaceChildren(el("b", {}, head), ...rows.map(([k, v, c]) => el("div", {}, c ? el("i", { style: `background:${c}` }) : null, el("span", {}, k), el("strong", {}, v))));
  tip.hidden = false;
  const r = tip.getBoundingClientRect(), x = Math.min(Math.max(8, e.clientX + 14), innerWidth - r.width - 8), y = e.clientY - r.height - 14;
  tip.style.transform = `translate(${x}px,${y < 8 ? e.clientY + 18 : y}px)`;
}
const hideTip = () => { tip.hidden = true; };
const hover = (node, f) => { node.addEventListener("pointermove", f); node.addEventListener("pointerdown", f); node.addEventListener("pointerleave", hideTip); };

// ---------- charts ----------
const ticks = (lo, hi, n = 4) => { const span = hi - lo || 1, p = 10 ** Math.floor(Math.log10(span / n)), q = span / n / p, step = (q > 5 ? 10 : q > 2 ? 5 : q > 1 ? 2 : 1) * p, out = []; for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-6; v += step) out.push(+v.toFixed(6)); if (out.at(-1) < hi) out.push(+(out.at(-1) + step).toFixed(6)); return out; };
const axisF = (v) => (Math.abs(v) >= 100 || Number.isInteger(v) ? N[0].format(v) : String(v));
function frame(box, height, lo, hi, label, cent) {
  const w = Math.max(260, box.clientWidth || 320), tk = cent ? [0, 25, 50, 75, 100] : ticks(Math.min(0, lo), hi), m = { l: 14 + Math.max(...tk.map((t) => axisF(t).length)) * 8, r: 12, t: 10, b: 28 };
  const y0 = Math.min(0, tk[0], lo), y1 = tk.at(-1), y = (v) => m.t + (1 - (v - y0) / (y1 - y0)) * (height - m.t - m.b);
  const g = s("svg", { viewBox: `0 0 ${w} ${height}`, width: w, height, role: "img", "aria-label": label });
  for (const t of tk) g.append(s("line", { x1: m.l, x2: w - m.r, y1: y(t), y2: y(t), class: t === 0 ? "ax" : "gr" }), s("text", { x: m.l - 7, y: y(t) + 4.5, "text-anchor": "end" }, axisF(t)));
  return { g, w, m, y, h: height };
}
function xLabels(f, labels, x) { const every = Math.ceil(labels.length / Math.max(2, Math.floor((f.w - f.m.l - f.m.r) / 58))); labels.forEach((t, i) => { if ((labels.length - 1 - i) % every === 0) f.g.append(s("text", { x: x(i), y: f.h - 7, "text-anchor": i === labels.length - 1 && every > 1 ? "end" : "middle", dx: i === labels.length - 1 && every > 1 ? 12 : 0 }, t)); }); }
function columns(box, { labels, series, f = auto, unit, height = 230, mark, title }) {
  const tot = labels.map((_, i) => series.reduce((a, q) => a + Math.max(0, q.v[i] ?? 0), 0)), neg = labels.map((_, i) => series.reduce((a, q) => a + Math.min(0, q.v[i] ?? 0), 0));
  if (!tot.some(Boolean) && !neg.some(Boolean)) return box.replaceChildren(el("p", { class: "d-none" }, "No figures for this selection."));
  const fr = frame(box, height, Math.min(...neg), Math.max(...tot), title, unit === "%"), step = (fr.w - fr.m.l - fr.m.r) / labels.length, bw = Math.min(24, Math.max(3, step - 2)), x = (i) => fr.m.l + step * (i + 0.5);
  labels.forEach((lab, i) => {
    let up = 0, dn = 0; const g = s("g", { class: mark != null && mark !== i ? "dim" : null });
    const top = series.reduce((k, q, j) => ((q.v[i] ?? 0) > 0 ? j : k), -1);
    series.forEach((q, j) => { const v = q.v[i] ?? 0; if (!v) return; const a = v > 0 ? up : dn, b = a + v; v > 0 ? (up = b) : (dn = b);
      const yt = fr.y(Math.max(a, b)), hh = Math.max(0.8, fr.y(Math.min(a, b)) - yt - (j !== top && v > 0 ? 2 : 0)), r = j === top || v < 0 ? Math.min(3, bw / 2, hh) : 0, X = x(i) - bw / 2, yy = yt + (j !== top && v > 0 ? 2 : 0);
      g.append(s("path", { fill: q.c, d: v > 0 ? `M${X} ${yy + hh}V${yy + r}q0 ${-r} ${r} ${-r}h${bw - 2 * r}q${r} 0 ${r} ${r}V${yy + hh}Z` : `M${X} ${yy}V${yy + hh - r}q0 ${r} ${r} ${r}h${bw - 2 * r}q${r} 0 ${r} ${-r}V${yy}Z` })); });
    const hit = s("rect", { x: x(i) - step / 2, y: 0, width: step, height: fr.h - 20, fill: "transparent" });
    hover(hit, (e) => showTip(e, lab, [...series.filter((q) => q.v[i] != null).map((q) => [q.n, `${f(q.v[i])} ${unit}`, q.c]).reverse(), ...(series.length > 1 ? [["Total", `${f(tot[i] + neg[i])} ${unit}`]] : [])]));
    fr.g.append(g, hit);
  });
  xLabels(fr, labels, x); box.replaceChildren(fr.g);
}
function lines(box, { labels, series, f = auto, unit, height = 250, title, zero = true }) {
  const vals = series.flatMap((q) => q.v).filter((v) => v != null);
  if (!vals.length) return box.replaceChildren(el("p", { class: "d-none" }, "No figures for this selection."));
  const fr = frame(box, height, zero ? 0 : Math.min(...vals), Math.max(...vals), title), x = (i) => fr.m.l + 6 + (labels.length < 2 ? 0 : i * (fr.w - fr.m.l - fr.m.r - 12) / (labels.length - 1));
  for (const q of [...series].reverse()) {
    let d = "", pen = false; q.v.forEach((v, i) => { if (v == null) { pen = false; return; } d += `${pen ? "L" : "M"}${x(i).toFixed(1)} ${fr.y(v).toFixed(1)}`; pen = true; });
    fr.g.append(s("path", { d, fill: "none", stroke: q.c, "stroke-width": q.thin ? 1.5 : 2.25, "stroke-linejoin": "round", "stroke-linecap": "round", opacity: q.thin ? 0.75 : null }));
    const li = q.v.findLastIndex((v) => v != null); if (li >= 0 && !q.thin) fr.g.append(s("circle", { cx: x(li), cy: fr.y(q.v[li]), r: 4.5, fill: q.c, class: "ring" }));
  }
  const cross = s("line", { y1: fr.m.t, y2: fr.h - fr.m.b, class: "cross", visibility: "hidden" }), hit = s("rect", { x: 0, y: 0, width: fr.w, height: fr.h, fill: "transparent" });
  hover(hit, (e) => { const b = fr.g.getBoundingClientRect(), i = Math.max(0, Math.min(labels.length - 1, Math.round((e.clientX - b.left - x(0)) / ((x(labels.length - 1) - x(0)) / Math.max(1, labels.length - 1))))); cross.setAttribute("x1", x(i)); cross.setAttribute("x2", x(i)); cross.setAttribute("visibility", "visible");
    showTip(e, labels[i], series.map((q) => [q.n, q.v[i] == null ? "n/a" : `${f(q.v[i])}${unit === "%" ? "" : " " + unit}`, q.c])); });
  hit.addEventListener("pointerleave", () => cross.setAttribute("visibility", "hidden"));
  xLabels(fr, labels, x); fr.g.append(cross, hit); box.replaceChildren(fr.g);
}
const legend = (items) => el("div", { class: "d-legend" }, items.map(([n, c]) => el("span", {}, el("i", { style: `background:${c}` }), n)));
const card = (title, sub, cls, ...kids) => { const box = el("div", { class: "d-plot" }); const c = el("section", { class: "d-card " + (cls ?? "") }, el("h3", {}, title), sub ? el("p", { class: "d-sub" }, sub) : null, kids, box); c.box = box; return c; };

// ---------- controls ----------
const save = () => ctx.store.set("data", { ...st, year: st.year === D.last ? null : st.year });
const set = (o) => { Object.assign(st, o); save(); draw(); };
const select = (label, value, options, on) => el("label", { class: "d-field" }, el("span", {}, label), (() => { const x = el("select", { onchange: (e) => on(e.target.value) }, options.map((o) => (Array.isArray(o) ? el("option", { value: o[0], selected: o[0] === value }, o[1]) : el("option", { value: o, selected: o === value }, o)))); return x; })());
const pick = (label, value, options, on) => el("div", { class: "d-seg", role: "group", "aria-label": label }, options.map(([k, t]) => el("button", { "aria-pressed": String(k === value), onclick: () => on(k) }, t)));

function draw() {
  hideTip();
  const css = (v) => `var(${v})`, ON = css("--d3"), OFF = css("--d1"), SER = ["--d1", "--d2", "--d3", "--d4"].map(css);
  const list = D.countries.filter(inGroup), sub = subject(), f = figures(sub), years = Array.from({ length: D.last - D.y0 + 1 }, (_, i) => D.y0 + i), yi = st.year - D.y0;
  const who = st.country || st.group, techTxt = { all: "onshore and offshore", on: "onshore", off: "offshore" }[st.tech], M = METRICS[st.metric];

  const range = el("input", { type: "range", min: D.y0 + 1, max: D.last, value: st.year, "aria-label": "Year" }), yearOut = el("output", {}, st.year);
  range.addEventListener("input", () => { yearOut.textContent = range.value; }); range.addEventListener("change", () => { set({ year: +range.value }); });
  const bar = el("div", { class: "d-bar" },
    select("Region or group", st.group, ["World", ...REGIONS, ...GROUPS], (v) => set({ group: v, country: "" })),
    select("Country", st.country, [["", "All countries"], ...[...list].sort((a, b) => a.n.localeCompare(b.n)).map((c) => [c.n, c.n])], (v) => set({ country: v })),
    el("div", { class: "d-field" }, el("span", {}, "Technology"), pick("Technology", st.tech, [["all", "All"], ["on", "Onshore"], ["off", "Offshore"]], (v) => set({ tech: v }))),
    el("label", { class: "d-field d-year" }, el("span", {}, "Year ", yearOut), range),
    el("button", { class: "btn small line", onclick: () => set({ ...DEFAULT, year: D.last }) }, "Reset"));

  const kpi = (v, u, l, note) => el("div", { class: "d-kpi" }, el("span", {}, l), el("strong", {}, v, v === "n/a" ? null : el("small", {}, " " + u)), el("em", {}, note));
  const rank = st.country ? D.countries.filter((c) => cap(c, yi) > 0).sort((a, b) => cap(b, yi) - cap(a, yi)).findIndex((c) => c.n === st.country) + 1 : 0;
  const allWind = st.tech === "all" ? "" : ", all wind";
  const kpis = el("div", { class: "d-kpis" },
    kpi(auto(f.gw), "GW", `Installed, end of ${st.year}`, st.tech === "all" ? `${auto(f.on)} onshore, ${auto(f.off)} offshore` : rank ? `no. ${rank} in the world` : techTxt),
    kpi(signed(f.add), "GW", `Added in ${st.year}`, f.grow == null ? "net of retirements" : `${signed(f.grow, pct)} in a year`),
    kpi(auto(f.twh), "TWh", `Generated in ${st.year}`, "all wind"),
    kpi(f.sh == null ? "n/a" : N[1].format(f.sh), "%", "Share of electricity", `${st.year}${allWind}`),
    kpi(f.cf == null ? "n/a" : N[1].format(f.cf), "%", "Capacity factor", `calculated${allWind}`),
    kpi(f.pipe ? auto(f.pipe[0]) : "n/a", "GW", "Under construction", D.pipeEdition ? `${D.pipeEdition}, all wind` : "all wind"),
    kpi(f.pipe ? auto(f.pipe[1] + f.pipe[2]) : "n/a", "GW", "Planned or announced", "many will not be built"),
    st.country ? kpi(auto(f.t30), "GW", "Plan for 2030", f.t30 ? `${N[0].format(f.done)}% built by ${D.last}` : "no wind-only figure") : kpi(String(list.filter((c) => cap(c, yi) >= 0.001).length), "", "Countries with wind", techTxt));

  // Map and ranking share one measure.
  const val = (c) => M.v(figures(c)), known = list.map((c) => [c, val(c)]).filter(([c, v]) => v != null && isFinite(v) && (st.metric !== "gap" || v > 0) && (st.metric !== "cf" && st.metric !== "sh" || cap(c, yi, "all") >= (st.metric === "cf" ? 0.5 : 0.1)));
  const sorted = [...known].sort((a, b) => b[1] - a[1]);
  const pos = sorted.map(([, v]) => v).filter((v) => v > 0).sort((a, b) => a - b);
  const nice = (v) => { const p = 10 ** Math.floor(Math.log10(v)); return [1, 2, 5, 10].map((k) => k * p).reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a)); };
  const cuts = [...new Set([0.35, 0.6, 0.78, 0.92].map((q) => (pos.length ? nice(pos[Math.floor(q * (pos.length - 1))]) : 0)))].filter(Boolean);
  const bin = (v) => (v == null ? -1 : v <= 0 ? 0 : 1 + cuts.filter((c) => v >= c).length);
  const at = new Map(known.map(([c, v]) => [c.n, v]));
  const map = s("svg", { viewBox: "20 5 960 420", role: "img", "aria-label": `World map: ${M.title}` });
  for (const [n, p] of Object.entries(W)) { if (n === "Antarctica") continue; const v = at.get(n), c = byName(n), node = s("path", { d: p.d, class: `b${bin(v)}${n === st.country ? " on" : ""}${c && !inGroup(c) ? " out" : ""}` });
    hover(node, (e) => showTip(e, n, [[M.title, v == null ? "no figure" : `${M.f(v)}${M.unit === "%" ? "" : " " + M.unit}`]])); if (c) node.addEventListener("click", () => set({ country: c.n === st.country ? "" : c.n, group: inGroup(c) ? st.group : "World" })); map.append(node); }
  if (st.country && map.querySelector(".on")) map.append(map.querySelector(".on"));
  const scale = el("div", { class: "d-scale" }, [["0", "none"], ...cuts.map((c, i) => [String(i + 1), i ? `${axisF(cuts[i - 1])} to ${axisF(c)}` : `under ${axisF(c)}`]), [String(cuts.length + 1), cuts.length ? `${axisF(cuts.at(-1))} or more` : "any"]].map(([k, t]) => el("span", {}, el("i", { class: "b" + k }), t)), el("span", {}, el("i", { class: "b-1" }), "no figure"));
  const top = sorted.slice(0, 12); if (st.country && at.has(st.country) && !top.some(([c]) => c.n === st.country)) top.push(sorted.find(([c]) => c.n === st.country));
  const max = Math.max(...top.map(([, v]) => v), 0.0001);
  const ranking = el("ol", { class: "d-rank" }, top.map(([c, v]) => el("li", {}, el("button", { "aria-pressed": String(c.n === st.country), onclick: () => set({ country: c.n === st.country ? "" : c.n }) }, el("em", {}, sorted.findIndex(([x]) => x === c) + 1), el("span", {}, c.n), el("i", {}, el("b", { style: `width:${Math.max(0.5, Math.max(0, v) / max * 100)}%` })), el("strong", {}, M.f(v))))));
  const metricBar = el("div", { class: "d-metrics" }, pick("Measure", st.metric, Object.entries(METRICS).map(([k, m]) => [k, m.label]), (v) => set({ metric: v })));
  const mapCard = el("section", { class: "d-card d-wide" }, el("h3", {}, `${M.title}, ${M.now ? "latest" : st.year}`), el("p", { class: "d-sub" }, `In ${M.unit === "%" ? "per cent" : M.unit}, ${M.about}. ${M.all ? "" : techTxt[0].toUpperCase() + techTxt.slice(1) + ". "}${st.metric === "cf" ? "Countries with 0.5 GW or more. " : st.metric === "sh" ? "Countries with 0.1 GW or more. " : ""}Select a country to focus every chart on it.`), metricBar, el("div", { class: "d-mapgrid" }, el("div", { class: "d-map" }, map, scale), ranking));

  const series = [st.tech !== "off" && { n: "Onshore", c: ON, v: sub.on }, st.tech !== "on" && { n: "Offshore", c: OFF, v: sub.off }].filter(Boolean);
  const leg2 = st.tech === "all" ? legend([["Onshore", ON], ["Offshore", OFF]]) : null;
  const cCap = card(`${who}: installed capacity`, "GW at year end", "", leg2), cAdd = card(`${who}: added each year`, "GW, net of retirements", "", leg2?.cloneNode(true));
  // Month by month, this year against the two before.
  const code = st.country ? sub.iso : st.group === "World" ? "WLD" : st.group === "EU" ? "EUU" : D.monthly[st.group] ? st.group : null, mon = (code && D.monthly[code]) || [], ys = [...new Set(mon.map(([m]) => m.slice(0, 4)))].slice(-3).reverse();
  const cMon = card(`${who}: output month by month`, "TWh, all wind", "", ys.length ? legend(ys.map((y, i) => [y, SER[i]])) : null);
  const cPipe = card(st.country ? `${who}: plan against pipeline` : `Biggest pipelines, ${st.group}`, `GW, ${D.pipeEdition ?? "latest edition"}. Only phases of 10 MW or more`, "", legend([["Under construction", SER[0]], ["Pre-construction", SER[1]], ["Announced", SER[2]]]));
  const showMk = D.makers && (!st.country || st.country === "United States");
  const lc = (st.country && D.lcoe?.[sub.iso]) || D.lcoe?.WLD || [], lcWho = st.country && D.lcoe?.[sub.iso] ? who : "World";
  const cCost = card(`${lcWho}: cost of new wind power`, "US dollars of 2025 per MWh, average of projects commissioned each year", showMk ? "" : "d-wide", legend([["Onshore", ON], ["Offshore", OFF]]));
  const cMk = card("United States: who made the turbines", "Share of the capacity put up each year, standing today", "", legend([...["GE Vernova", "Vestas", "Siemens Gamesa", "Nordex Acciona"].map((m, i) => [m, SER[i]]), ["Other makers", css("--other")]]));

  // Compare
  const CM = METRICS[st.cmpMetric], cmp = st.cmp.map((n) => [n, byName(n)]);
  const cCmp = card("Compare countries", `${CM.title}, ${CM.unit}`, "d-wide", el("div", { class: "d-cmp" }, pick("Measure to compare", st.cmpMetric, ["sh", "gw", "add", "cf", "twh"].map((k) => [k, METRICS[k].label]), (v) => set({ cmpMetric: v })),
    el("div", { class: "d-cmpsel" }, cmp.map(([n], i) => el("label", {}, el("i", { style: `background:${SER[i]}` }), el("span", { class: "vh" }, `Country ${i + 1}`), el("select", { onchange: (e) => { const x = [...st.cmp]; x[i] = e.target.value; set({ cmp: x }); } }, ["", "World", ...D.countries.map((c) => c.n).sort((a, b) => a.localeCompare(b))].map((o) => el("option", { value: o, selected: o === n }, o || "None"))))))));

  // Table
  const COLS = [["n", "Country", (c) => c.n], ["gw", "Installed GW", (c, a) => a.gw], ["on", "Onshore", (c, a) => a.on], ["off", "Offshore", (c, a) => a.off], ["add", "Added GW", (c, a) => a.add], ["grow", "Growth %", (c, a) => a.grow], ["twh", "Output TWh", (c, a) => a.twh], ["sh", "Share %", (c, a) => a.sh], ["cf", "Cap. factor %", (c, a) => a.cf], ["con", "Building GW", (c, a) => a.pipe?.[0]], ["plan", "Planned GW", (c, a) => a.pipe && a.pipe[1] + a.pipe[2]], ["t30", "2030 plan GW", (c, a) => a.t30], ["done", "% of plan", (c, a) => a.done]];
  const rows = list.map((c) => { const a = figures(c); return Object.fromEntries(COLS.map(([k, , g]) => [k, g(c, a) ?? null])); }).filter((r) => r.gw > 0 || r.con > 0);
  rows.sort((a, b) => { const x = a[st.sort], y = b[st.sort]; return x == null ? 1 : y == null ? -1 : (typeof x === "string" ? x.localeCompare(y) : x - y) * st.dir; });
  const show = rows.slice(0, st.rows);
  const cell = (k, v) => (v == null ? "·" : k === "n" ? v : ["add"].includes(k) ? signed(v) : ["grow"].includes(k) ? signed(v, (x) => N[1].format(x)) : ["sh", "cf"].includes(k) ? N[1].format(v) : k === "done" ? N[0].format(v) : v === 0 ? "0" : auto(v));
  const csvOut = () => { const q = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`, t = [[...COLS.map((c) => c[1]), "Year", "Technology filter"], ...rows.map((r) => [...COLS.map(([k]) => (typeof r[k] === "number" ? Math.round(r[k] * 1000) / 1000 : r[k])), st.year, techTxt])].map((r) => r.map(q).join(",")).join("\r\n") + `\r\n\r\n"Sources: IRENA (capacity), Ember CC BY 4.0 (output, share, 2030 plans), Global Energy Monitor CC BY 4.0 (pipeline). Capacity factor calculated by WindBrief."`;
    const a = el("a", { href: URL.createObjectURL(new Blob(["\ufeff" + t], { type: "text/csv;charset=utf-8" })), download: `wind-data-${st.group.toLowerCase().replace(/\W+/g, "-")}-${st.year}.csv` }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); ctx.toast(`${rows.length} countries downloaded.`); };
  const tbl = el("section", { class: "d-card d-wide" }, el("div", { class: "d-thead" }, el("div", {}, el("h3", {}, `All the figures, ${st.year}`), el("p", { class: "d-sub" }, `${rows.length} countries${st.group === "World" ? "" : " in " + (GROUPS.includes(st.group) ? "the " : "") + st.group}. Select a heading to sort.`)), el("button", { class: "btn small", onclick: csvOut }, "Download for Excel")),
    el("div", { class: "d-scroll", tabindex: "0" }, el("table", { class: "d-table" }, el("thead", {}, el("tr", {}, COLS.map(([k, t]) => el("th", { "aria-sort": st.sort === k ? (st.dir < 0 ? "descending" : "ascending") : null }, el("button", { onclick: () => set({ sort: k, dir: st.sort === k ? -st.dir : k === "n" ? 1 : -1 }) }, t, st.sort === k ? (st.dir < 0 ? " ↓" : " ↑") : ""))))),
      el("tbody", {}, show.map((r) => el("tr", { class: r.n === st.country ? "on" : null }, COLS.map(([k]) => (k === "n" ? el("th", { scope: "row" }, el("button", { onclick: () => { set({ country: r.n }); root.scrollIntoView({ block: "start" }); } }, r.n)) : el("td", {}, cell(k, r[k]))))))))),
    rows.length > st.rows ? el("button", { class: "btn small line", onclick: () => set({ rows: 999 }) }, `Show all ${rows.length}`) : st.rows > 15 && rows.length > 15 ? el("button", { class: "btn small line", onclick: () => set({ rows: 15 }) }, "Show fewer") : null);

  // Spain, and how far the sources agree.
  const sMax = SPAIN.rows[0][1], rest = SPAIN.total - SPAIN.rows.reduce((a, r) => a + r[1], 0);
  const cSpain = el("section", { class: "d-card" }, el("h3", {}, "Spain: where the wind farms are"), el("p", { class: "d-sub" }, `GW at the end of ${SPAIN.year}, the five largest regions. National total: ${N[1].format(SPAIN.total)} GW`),
    el("ol", { class: "d-rank" }, [...SPAIN.rows, ["Rest of Spain", rest]].map(([n, v], i) => el("li", {}, el("div", {}, el("em", {}, i < 5 ? i + 1 : ""), el("span", {}, n), el("i", {}, el("b", { style: `width:${v / Math.max(sMax, rest) * 100}%` })), el("strong", {}, N[2].format(v)))))),
    el("p", { class: "d-src" }, "Source: ", el("a", { href: "https://aeeolica.org/sobre-la-eolica/la-eolica-en-datos/", target: "_blank", rel: "noopener" }, "AEE, the Spanish wind association"), ". Its total is a little below IRENA's."));
  const li = CHECK.year - D.y0, irena = (n) => { const c = byName(n); return c.on[li] + c.off[li]; };
  const cCheck = el("section", { class: "d-card" }, el("h3", {}, "Do the sources agree?"), el("p", { class: "d-sub" }, `Installed GW at the end of ${CHECK.year}, two independent counts`),
    el("table", { class: "d-table d-check" }, el("thead", {}, el("tr", {}, ["", "IRENA", "GWEC", "Difference"].map((t) => el("th", {}, t)))), el("tbody", {}, CHECK.rows.map(([n, g]) => el("tr", {}, el("th", { scope: "row" }, n), el("td", {}, N[1].format(irena(n))), el("td", {}, N[1].format(g)), el("td", {}, `${signed((g / irena(n) - 1) * 100, (x) => N[1].format(x))}%`))))),
    el("p", { class: "d-src" }, "IRENA counts from governments; ", el("a", { href: "https://tethys.pnnl.gov/sites/default/files/publications/GWEC-2026.pdf", target: "_blank", rel: "noopener" }, "GWEC, Global Wind Report 2026"), ", from industry associations and turbine makers. Australia is the largest gap with Ember, which counts 16.4 GW against 14.5 at IRENA."));

  const link = (u, t) => el("a", { href: u, target: "_blank", rel: "noopener" }, t);
  const src = el("section", { class: "d-card d-wide d-sources" }, el("h3", {}, "Where the figures come from"), el("ul", {},
    el("li", {}, el("b", {}, "Capacity: "), link("https://www.irena.org/Data", "IRENA"), `, edition of ${D.irenaEdition}, to ${D.last}.`),
    el("li", {}, el("b", {}, "Output, share of electricity and 2030 plans: "), link("https://ember-energy.org/data/", "Ember"), " (CC BY 4.0). The 2030 figure is a government target where there is one and an official projection where there is not. China only has a joint wind and solar figure, so none is shown. Spain uses the 62 GW in its official plan, offshore included."),
    el("li", {}, el("b", {}, "Pipeline: "), link("https://globalenergymonitor.org/projects/global-wind-power-tracker/", "Global Energy Monitor"), ` (CC BY 4.0), ${D.pipeEdition ?? ""}. It leaves out phases under 10 MW.`),
    el("li", {}, el("b", {}, "Cost: "), "IRENA, through ", link("https://ourworldindata.org/grapher/levelized-cost-of-energy", "Our World in Data"), "."),
    el("li", {}, el("b", {}, "Turbines in the United States: "), link("https://energy.usgs.gov/uswtdb/", "US Wind Turbine Database"), " (public domain). The latest year can be incomplete."),
    el("li", {}, el("b", {}, "Capacity factor: "), "calculated here from output and the average of capacity at the start and end of the year. It mixes two sources and is an estimate; results above 55% are left out because the sources clearly do not match."),
    el("li", {}, `Checked every day; last check ${new Date(D.checked).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}.${D.failed?.length ? " One or more sources did not answer, so their previous figures are shown." : ""}`)));

  const news = st.country ? el("div", { class: "d-focus" }, el("p", {}, el("b", {}, st.country), rank ? `, no. ${rank} in the world by ${st.tech === "all" ? "" : techTxt + " "}capacity in ${st.year}` : ""), el("button", { class: "btn small", onclick: () => ctx.news(st.country) }, `News about ${st.country}`), el("button", { class: "btn small line", onclick: () => set({ country: "" }) }, "Back to all countries")) : null;
  root.replaceChildren(bar, ...(news ? [news] : []), kpis, el("div", { class: "d-grid" }, mapCard, cCap, cAdd, cMon, cPipe, cCmp, cCost, ...(showMk ? [cMk] : []), tbl, cSpain, cCheck, src));

  columns(cCap.box, { labels: years, series, unit: "GW", mark: st.year === D.last ? null : yi, title: "Installed capacity by year" });
  columns(cAdd.box, { labels: years.slice(1), series: series.map((q) => ({ ...q, v: q.v.slice(1).map((v, i) => v - q.v[i]) })), f: signed, unit: "GW", mark: st.year === D.last ? null : yi - 1, title: "Capacity added by year" });
  if (ys.length) lines(cMon.box, { labels: MONTHS, series: ys.map((y, k) => ({ n: y, c: SER[k], thin: k > 0, v: MONTHS.map((_, i) => mon.find(([m]) => m === `${y}-${String(i + 1).padStart(2, "0")}`)?.[1] ?? null) })), unit: "TWh", title: "Monthly wind output" });
  else cMon.box.replaceChildren(el("p", { class: "d-none" }, st.country ? "No monthly figures are published for this country." : "Monthly figures are shown for the World, the EU, the G20, the OECD or a single country."));
  const pl = st.country ? [sub].filter((c) => c.pipe) : [...list].filter((c) => c.pipe).sort((a, b) => b.pipe[0] + b.pipe[1] + b.pipe[2] - a.pipe[0] - a.pipe[1] - a.pipe[2]).slice(0, 8);
  const hb = (n, parts, m, t) => { const r = el("div", { class: "d-hb" }, el("span", {}, n), el("i", {}, parts.map(([v, c]) => (v > 0 ? el("b", { style: `flex:0 0 ${v / m * 100}%;background:${c}` }) : null))), el("strong", {}, auto(t))); hover(r, (e) => showTip(e, n, parts.map(([v, c, k]) => [k, `${auto(v)} GW`, c]))); return r; };
  const sumP = (c) => c.pipe[0] + c.pipe[1] + c.pipe[2], pm = Math.max(...pl.map(sumP), st.country ? Math.max(cap(sub, D.last - D.y0, "all"), sub.t30 ?? 0) : 0, 0.001);
  cPipe.box.replaceChildren(pl.length ? el("div", { class: "d-hbs" }, st.country ? [hb(`Installed ${D.last}`, [[cap(sub, D.last - D.y0, "all"), css("--other"), "Installed"]], pm, cap(sub, D.last - D.y0, "all")), sub.t30 ? hb("Plan for 2030", [[sub.t30, css("--ink-3"), "Plan"]], pm, sub.t30) : null].filter(Boolean) : null, pl.map((c) => hb(st.country ? "Pipeline" : c.n, c.pipe.map((v, i) => [v, SER[i], ["Under construction", "Pre-construction", "Announced"][i]]), pm, sumP(c)))) : el("p", { class: "d-none" }, "No pipeline figures for this selection."));
  lines(cCost.box, { labels: lc.map((r) => r[0]), series: [{ n: "Onshore", c: ON, v: lc.map((r) => r[1]) }, { n: "Offshore", c: OFF, v: lc.map((r) => r[2]) }], unit: "$/MWh", f: (v) => N[0].format(v), title: "Cost of new wind power" });
  if (showMk) { const my = Object.keys(D.makers).filter((y) => +y <= D.last).sort(), names = ["GE Vernova", "Vestas", "Siemens Gamesa", "Nordex Acciona", "Other makers"], tot = my.map((y) => Object.values(D.makers[y]).reduce((a, b) => a + b, 0)); columns(cMk.box, { labels: my, series: names.map((n, i) => ({ n, c: i < 4 ? SER[i] : css("--other"), v: my.map((y, j) => (D.makers[y][n] ?? 0) / tot[j] * 100) })), f: (v) => N[0].format(v), unit: "%", height: 250, title: "Turbine makers by year" }); }
  lines(cCmp.box, { labels: years.slice(1), series: cmp.filter(([, c]) => c).map(([n, c]) => ({ n, c: SER[st.cmp.indexOf(n)], v: years.slice(1).map((y) => CM.v(figures(c, y))) })), f: CM.f, unit: CM.unit, height: 300, title: `Comparison: ${CM.title}` });
  $status(`${who}${st.tech === "all" ? "" : ", " + techTxt}, ${st.year}. Statistics, not news: yearly figures to ${D.last}, monthly output to ${MONTHS[+D.monthly.WLD?.at(-1)[0].slice(5) - 1] ?? ""} ${D.monthly.WLD?.at(-1)[0].slice(0, 4) ?? ""} for the world.`);
}
let $status = () => {};

export async function renderStats(target, context) {
  ctx = context; $status = context.status;
  if (!D) {
    target.replaceChildren(el("p", { class: "d-none" }, "Loading the figures…"));
    try { [D, W] = await Promise.all(["data/stats.json", "world.json"].map((u) => fetch(u).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }))); }
    catch { D = null; target.replaceChildren(el("div", { class: "empty" }, el("h3", {}, "Couldn't load the figures"), el("button", { class: "btn", onclick: () => renderStats(target, context) }, "Try again"))); return; }
    st = { ...DEFAULT, ...ctx.store.get("data", {}) }; st.year ??= D.last;
    if (!(st.year > D.y0 && st.year <= D.last)) st.year = D.last; if (st.country && !byName(st.country)) st.country = ""; if (!METRICS[st.metric]) st.metric = "gw";
    tip = el("div", { class: "d-tip", role: "tooltip", hidden: true }); document.body.append(tip);
    addEventListener("scroll", hideTip, { passive: true });
    ro = new ResizeObserver(() => { const w = root?.clientWidth; if (w && Math.abs(w - lastW) > 4) { lastW = w; draw(); } });
  }
  if (!context.active()) return;
  if (root !== target) { if (root) ro.unobserve(root); root = target; ro.observe(root); }
  lastW = root.clientWidth; draw();
}
export const leaveStats = () => { if (tip) hideTip(); };
