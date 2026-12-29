// WindBrief front end. No framework: one data file, filters in the URL, everything else in localStorage.
const $ = (s, r = document) => r.querySelector(s);
const h = (tag, attrs = {}, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(kid));
  return el;
};
const put = (el, ...kids) => el.replaceChildren(...kids.flat(3).filter((k) => k != null && k !== false));
const svg = (d, extra = "") => {
  const t = document.createElement("template");
  t.innerHTML = `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"${extra}/></svg>`;
  return t.content.firstChild;
};
const ICON = { mail: "M3 5.5h14v9H3zM3.5 6l6.5 5 6.5-5", star: "M10 2.8l2.2 4.6 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5L2.8 8.1l5-.7z", arrow: "M4 10h12M11 5l5 5-5 5", close: "M5 5l10 10M15 5L5 15" };
const store = {
  get: (k, d) => { try { return JSON.parse(localStorage.getItem("wb." + k)) ?? d; } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem("wb." + k, JSON.stringify(v)); } catch {} },
};
const PREF_DEFAULTS = {
  theme: "system", size: "normal", density: "comfortable", briefs: true,
  startTab: "brief", startRange: 24, startWith: "last", topN: 30, refreshMin: 10,
  hideMarkets: [], watchCountries: "", watchCompanies: "", mutedSources: "", mutedWords: "", minScore: 0,
  newTab: true, hideRead: false,
  mailTo: "", mailCc: "", mailSubject: "Wind briefing, {date}", mailGreeting: "Hi,\n\nToday's main wind stories:", mailSignoff: "Best regards,", mailBriefs: true, mailGroup: false, mailSource: true, mailCount: 10,
};
let prefs = { ...PREF_DEFAULTS, ...store.get("prefs", {}) };
const listOf = (str) => String(str ?? "").split(/[,;\n]/).map((x) => x.trim().toLowerCase()).filter(Boolean);
function applyPrefs() {
  const r = document.documentElement;
  prefs.theme === "system" ? delete r.dataset.theme : (r.dataset.theme = prefs.theme);
  prefs.size === "normal" ? delete r.dataset.size : (r.dataset.size = prefs.size);
  r.dataset.density = prefs.density; r.dataset.briefs = prefs.briefs ? "on" : "off";
  prefs._wc = listOf(prefs.watchCountries); prefs._wco = listOf(prefs.watchCompanies);
  prefs._ms = listOf(prefs.mutedSources); prefs._mw = listOf(prefs.mutedWords);
}
const onWatch = (it) => (it.countries ?? []).some((c) => prefs._wc.includes(c.toLowerCase())) || (it.companies ?? []).some((c) => prefs._wco.includes(c.toLowerCase())) || (prefs._wco.length && prefs._wco.some((w) => it.title.toLowerCase().includes(w)));
const allowed = (it) => !prefs.hideMarkets.includes(it.segment) && it.score >= prefs.minScore && !prefs._ms.includes(it.source.toLowerCase()) && !prefs._mw.some((w) => it.title.toLowerCase().includes(w));
const picked = new Map();
const safeUrl = (u) => (/^https?:\/\//i.test(u ?? "") ? u : "#");

const WIND = ["Offshore wind", "Floating wind", "Onshore wind", "Wind (general)"];
const FACETS = [
  { key: "segment", label: "Market", get: (it) => [it.segment], order: [...WIND, "Solar", "Storage", "Hydrogen", "Grid", "Renewables (general)"] },
  { key: "topic", label: "Topic", get: (it) => [it.topic], order: ["Policy & regulation", "Auctions & tenders", "Projects & construction", "Finance & deals", "Corporate & earnings", "Technology & turbines", "Supply chain & manufacturing", "Grid & markets", "Legal & permitting", "Environment & community", "Research & data", "Other"] },
  { key: "region", label: "Region", get: (it) => [it.region], order: ["Europe", "Asia-Pacific", "North America", "Latin America", "Middle East & Africa", "Global"] },
  { key: "country", label: "Country", get: (it) => it.countries ?? [] },
  { key: "company", label: "Company", get: (it) => it.companies ?? [] },
  { key: "source", label: "Source", get: (it) => [it.source] },
];
const DEFAULT_VIEWS = [
  { name: "Offshore · Asia-Pacific", f: { segment: ["Offshore wind", "Floating wind"], region: ["Asia-Pacific"] } },
  { name: "Policy & auctions", f: { topic: ["Policy & regulation", "Auctions & tenders"] } },
  { name: "Europe wind", f: { segment: WIND, region: ["Europe"] } },
];
const SEG_DOT = { "Offshore wind": "s-off", "Floating wind": "s-flo", "Onshore wind": "s-on", "Wind (general)": "s-wind" };

let data = { items: [], generated: null, mode: "keywords" };
let world = null;
applyPrefs();
const state = { tab: "brief", range: 24, q: "", f: {}, limit: prefs.topN };
const expanded = new Set();
let read = new Set(store.get("read", []));
let saved = store.get("saved", {});
let views = store.get("views", DEFAULT_VIEWS);
const lastVisit = store.get("lastVisit", 0);

// ---------- state <-> URL ----------
function encodeState() {
  const p = new URLSearchParams();
  if (state.tab !== "brief") p.set("tab", state.tab);
  if (state.range !== 24) p.set("range", state.range);
  if (state.q) p.set("q", state.q);
  for (const { key } of FACETS) if (state.f[key]?.length) p.set(key, state.f[key].join("|"));
  return p.toString();
}
function decodeState(str) {
  const p = new URLSearchParams(str);
  state.tab = ["brief", "latest", "saved"].includes(p.get("tab")) ? p.get("tab") : "brief";
  state.range = [24, 48, 168].includes(+p.get("range")) ? +p.get("range") : 24;
  state.q = p.get("q") ?? "";
  state.f = {};
  for (const { key } of FACETS) if (p.get(key)) state.f[key] = p.get(key).split("|").filter(Boolean);
}
function persist() {
  const s = encodeState();
  history.replaceState(null, "", s ? "#" + s : location.pathname + location.search);
  store.set("state", s);
}
const sameF = (a, b) => FACETS.every(({ key }) => [...(a[key] ?? [])].sort().join("|") === [...(b[key] ?? [])].sort().join("|"));
const activeCount = () => FACETS.reduce((n, { key }) => n + (state.f[key]?.length ?? 0), 0) + (state.q ? 1 : 0);

// ---------- filtering ----------
const ageH = (it) => (Date.now() - Date.parse(it.date)) / 36e5;
const eff = (it) => it.score + Math.min(12, 3 * ((it.n ?? 1) - 1)) - Math.min(ageH(it), 72) * 0.25 + (onWatch(it) ? 18 : 0);
function matches(it, skip) {
  if (state.tab !== "saved" && (ageH(it) > state.range || (prefs.hideRead && read.has(it.id)))) return false;
  if (state.q) {
    const hay = `${it.title} ${it.brief ?? ""} ${it.source} ${(it.companies ?? []).join(" ")} ${(it.countries ?? []).join(" ")}`.toLowerCase();
    if (!state.q.toLowerCase().split(/\s+/).every((w) => hay.includes(w))) return false;
  }
  for (const fc of FACETS) {
    if (fc.key === skip) continue;
    const want = state.f[fc.key];
    if (want?.length && !fc.get(it).some((v) => want.includes(v))) return false;
  }
  return true;
}
const pool = () => (state.tab === "saved" ? Object.values(saved) : data.items.filter(allowed));
function visible() {
  const list = pool().filter((it) => matches(it));
  if (state.tab === "brief") list.sort((a, b) => eff(b) - eff(a));
  else if (state.tab === "saved") list.sort((a, b) => (b.savedAt ?? 0) - (a.savedAt ?? 0));
  else list.sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
  return list;
}

// ---------- formatting ----------
function ago(iso) {
  const m = Math.max(1, Math.round((Date.now() - Date.parse(iso)) / 6e4));
  if (m < 60) return `${m} min`;
  if (m < 60 * 36) return `${Math.round(m / 60)} h`;
  return `${Math.round(m / 1440)} d`;
}
function capacity(it) {
  if (it.facts?.capacity_mw) return fmtMW(it.facts.capacity_mw);
  const m = it.title.match(/(\d+(?:[.,]\d+)?)\s?-?\s?(GW|MW)\b/i);
  return m ? `${m[1].replace(",", ".")} ${m[2].toUpperCase()}` : null;
}
const fmtMW = (mw) => (mw >= 1000 ? `${+(mw / 1000).toFixed(2)} GW` : `${+mw.toFixed(1)} MW`);

// ---------- actions ----------
function toggle(key, value) {
  const cur = new Set(state.f[key] ?? []);
  cur.has(value) ? cur.delete(value) : cur.add(value);
  state.f[key] = [...cur];
  state.limit = prefs.topN;
  render();
}
function setOnly(key, value) {
  state.f[key] = [value];
  state.limit = prefs.topN;
  closeDetail();
  render();
  window.scrollTo({ top: 0, behavior: "smooth" });
}
function markRead(it) {
  if (read.has(it.id)) return;
  read.add(it.id);
  store.set("read", [...read].slice(-1500));
  document.getElementById("s-" + it.id)?.classList.add("read");
}
function toggleSaved(it) {
  if (saved[it.id]) delete saved[it.id];
  else saved[it.id] = { ...it, savedAt: Date.now() };
  store.set("saved", saved);
  render();
}

// ---------- render ----------
function render() {
  persist();
  renderChrome();
  renderFacets();
  renderList();
}

function renderChrome() {
  for (const b of document.querySelectorAll(".tabs button")) b.setAttribute("aria-selected", b.dataset.tab === state.tab);
  for (const b of document.querySelectorAll(".range button")) b.setAttribute("aria-pressed", +b.dataset.range === state.range);
  $(".range").hidden = state.tab === "saved";
  const nSaved = Object.keys(saved).length;
  $("#savedCount").textContent = nSaved ? nSaved : "";
  const n = activeCount();
  $("#activeCount").hidden = !n; $("#activeCount").textContent = n;
  $("#clear").hidden = !n;
  if ($("#q").value !== state.q) $("#q").value = state.q;

  // Saved views
  const hasF = FACETS.some(({ key }) => state.f[key]?.length);
  $("#views").replaceChildren(...views.map((v, i) =>
    h("button", { class: "chip", "aria-pressed": String(sameF(v.f, state.f)), onclick: () => { state.f = sameF(v.f, state.f) ? {} : structuredClone(v.f); state.limit = prefs.topN; render(); } },
      v.name,
      h("span", { class: "x", role: "button", "aria-label": `Delete view ${v.name}`, title: "Delete view", onclick: (e) => { e.stopPropagation(); views.splice(i, 1); store.set("views", views); render(); } }, "×"))));
  $("#saveViewBtn").hidden = !hasF || views.some((v) => sameF(v.f, state.f)) || !$("#saveView").hidden;

  // Applied filters above the list
  const chips = [];
  if (state.q) chips.push(h("button", { class: "chip", onclick: () => { state.q = ""; render(); } }, `“${state.q}”`, h("span", { class: "x" }, "×")));
  for (const { key } of FACETS) for (const v of state.f[key] ?? []) chips.push(h("button", { class: "chip", title: "Remove filter", onclick: () => toggle(key, v) }, v, h("span", { class: "x" }, "×")));
  $("#applied").replaceChildren(...chips);
}

function renderFacets() {
  const blocks = FACETS.map((fc) => {
    const counts = new Map();
    for (const it of pool()) if (matches(it, fc.key)) for (const v of fc.get(it)) counts.set(v, (counts.get(v) ?? 0) + 1);
    const sel = state.f[fc.key] ?? [];
    for (const v of sel) if (!counts.has(v)) counts.set(v, 0);
    let opts = [...counts];
    if (fc.order) opts.sort((a, b) => fc.order.indexOf(a[0]) - fc.order.indexOf(b[0]));
    else opts.sort((a, b) => sel.includes(b[0]) - sel.includes(a[0]) || b[1] - a[1] || a[0].localeCompare(b[0]));
    if (!opts.length) return null;
    const cap = fc.order ? 99 : 8;
    const open = expanded.has(fc.key);
    const shown = open ? opts : opts.slice(0, Math.max(cap, sel.length));
    return h("section", { class: "facet" },
      h("h3", {}, fc.label),
      h("ul", {}, shown.map(([v, n]) => h("li", {}, h("button", { class: "opt" + (n ? "" : " zero"), "aria-pressed": String(sel.includes(v)), onclick: () => toggle(fc.key, v) },
        h("span", { class: "box" }), fc.key === "segment" ? h("span", { class: "dot " + (SEG_DOT[v] ?? "") }) : null,
        h("span", { class: "name" }, v), h("span", { class: "n" }, n))))),
      opts.length > cap ? h("button", { class: "link", onclick: () => { open ? expanded.delete(fc.key) : expanded.add(fc.key); renderFacets(); } }, open ? "Show fewer" : `Show all ${opts.length}`) : null);
  });
  $("#facets").replaceChildren(...blocks.filter(Boolean));
}

function storyRow(it, i) {
  const lead = state.tab === "brief" && i === 0 && !activeCount();
  const cap = capacity(it);
  const tags = [
    h("button", { class: "tag", onclick: () => setOnly("segment", it.segment) }, h("span", { class: "dot " + (SEG_DOT[it.segment] ?? "") }), it.segment),
    ...(it.countries ?? []).slice(0, 2).map((c) => h("button", { class: "tag", onclick: () => setOnly("country", c) }, c)),
    it.topic !== "Other" ? h("button", { class: "tag", onclick: () => setOnly("topic", it.topic) }, it.topic) : null,
  ].filter(Boolean);
  const isNew = lastVisit && Date.parse(it.date) > lastVisit && !read.has(it.id);
  return h("li", { class: `story${lead ? " lead" : ""}${read.has(it.id) ? " read" : ""}${onWatch(it) ? " watch" : ""}`, id: "s-" + it.id },
    h("div", {},
      h("div", { class: "rank", "aria-hidden": "true" }, state.tab === "brief" ? i + 1 : ""),
      state.tab !== "brief" ? h("div", { class: "when" }, ago(it.date)) : null),
    h("div", {},
      h("h3", {}, h("a", { href: safeUrl(it.url), target: prefs.newTab ? "_blank" : null, rel: "noopener", onclick: () => markRead(it), onauxclick: () => markRead(it) }, it.title)),
      it.brief ? h("p", { class: "brief" }, it.brief) : null,
      h("div", { class: "meta" },
        h("span", { class: "src" }, it.source),
        (it.n ?? 1) > 1 ? h("span", {}, `+${it.n - 1} more`) : null,
        h("span", { class: "sep" }), h("span", {}, isNew ? "New · " : "", ago(it.date) + " ago"),
        cap ? [h("span", { class: "sep" }), h("span", { class: "cap" }, cap)] : null,
        h("span", { class: "sep" }), ...tags.flatMap((t, j) => (j ? [h("span", { class: "sep" }), t] : [t])),
        h("button", { class: "more-info", onclick: () => openDetail(it) }, "More info", svg(ICON.arrow)))),
    h("div", { class: "acts" },
      h("button", { class: "icon-btn" + (picked.has(it.id) ? " picked" : ""), "aria-pressed": String(picked.has(it.id)), "aria-label": picked.has(it.id) ? "Remove from email" : "Add to email", title: picked.has(it.id) ? "Remove from email" : "Add to email", onclick: () => { picked.has(it.id) ? picked.delete(it.id) : picked.set(it.id, it); renderList(); renderTray(); } }, svg(ICON.mail)),
      h("button", { class: "icon-btn", "aria-pressed": String(!!saved[it.id]), "aria-label": saved[it.id] ? "Remove from saved" : "Save story", title: saved[it.id] ? "Remove from saved" : "Save story", onclick: () => toggleSaved(it) }, svg(ICON.star))));
}

function renderList() {
  const all = visible();
  const shown = all.slice(0, state.limit);
  const rangeTxt = state.range === 168 ? "7 days" : `${state.range} hours`;
  $("#status").textContent = !data.generated ? "" :
    state.tab === "saved" ? (all.length ? `${all.length} saved ${all.length === 1 ? "story" : "stories"}` : "") :
    all.length ? `${state.tab === "brief" ? `Top ${Math.min(shown.length, all.length)} of ${all.length}` : all.length} ${all.length === 1 ? "story" : "stories"} from the last ${rangeTxt}${state.tab === "brief" ? ", ranked by importance" : ""}` : "";
  if (!data.generated) return $("#list").replaceChildren(...Array.from({ length: 6 }, () => h("li", { class: "skeleton" })));
  if (!all.length) {
    const empty = state.tab === "saved" && !activeCount()
      ? h("li", { class: "empty" }, h("h3", {}, "Nothing saved yet"), h("p", {}, "Use the star on any story to keep it here. Saved stories stay on this device even after they leave the weekly feed."))
      : h("li", { class: "empty" }, h("h3", {}, "No stories match these filters"),
          h("p", {}, state.range < 168 && state.tab !== "saved" ? `Nothing in the last ${rangeTxt}. Widen the time range or drop a filter.` : "Try removing a filter or two."),
          state.range < 168 && state.tab !== "saved" ? h("button", { class: "btn", onclick: () => { state.range = 168; render(); } }, "Search the last 7 days") : h("button", { class: "btn", onclick: clearAll }, "Clear all filters"));
    $("#list").replaceChildren(empty);
  } else $("#list").replaceChildren(...shown.map(storyRow));
  $("#more").hidden = all.length <= state.limit;
}

function renderEdition() {
  if (!data.generated) return;
  const day = new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
  $("#edition").replaceChildren(h("b", {}, day), ` · updated ${ago(data.generated)} ago`);
  $("#footInfo").textContent = `${data.items.length} stories from the last 7 days, gathered from ${data.sourcesTotal ?? "many"} feeds and searches and refreshed around the clock. ${data.mode === "ai" ? "Ranked, tagged and summarised by an AI editor." : "Ranked and tagged automatically by keyword."}`;
}

// ---------- detail panel ----------
let lastFocus = null;
function closeDetail() {
  if ($("#detail").hidden) return;
  $("#detail").hidden = true; $("#scrim").hidden = true;
  lastFocus?.focus?.();
}
async function openDetail(it) {
  lastFocus = document.activeElement;
  $("#detail").classList.remove("settings");
  const f = it.facts;
  const cap = capacity(it);
  const filterBtn = (key, v) => h("button", { onclick: () => setOnly(key, v), title: `Show only ${v}` }, v);
  const join = (nodes) => nodes.flatMap((n, i) => (i ? [", ", n] : [n]));
  const rows = [];
  const row = (k, v) => { if (v != null && v !== "" && !(Array.isArray(v) && !v.length)) rows.push(h("dt", {}, k), h("dd", {}, v)); };
  if (f) {
    row("Project", f.project);
    row("Technology", f.technology);
    row("Status", f.status);
    row("Location", [f.location, f.country].filter(Boolean).join(", "));
    row("Developers & owners", f.owners?.length ? f.owners.map((o) => h("div", {}, o.name, o.stake ? h("span", { class: "sub" }, ` · ${o.stake}`) : null)) : null);
    row("Turbines", f.turbines);
    row("Grid connection", f.grid);
    row("Offtake", f.offtake);
    row("Auction", [f.auction_name, f.auction_date].filter(Boolean).join(" · "));
    row("Auction volume", f.auction_volume);
    row("Price", f.price);
    row("Commissioning", f.commissioning);
    row("Investment", f.investment);
    row("Notes", f.notes);
  }
  row("Market", filterBtn("segment", it.segment));
  row("Topic", it.topic !== "Other" ? filterBtn("topic", it.topic) : null);
  row(f ? "Countries" : "Country", it.countries?.length ? join(it.countries.map((c) => filterBtn("country", c))) : it.region !== "Global" ? filterBtn("region", it.region) : null);
  row("Companies", it.companies?.length ? join(it.companies.map((c) => filterBtn("company", c))) : null);

  const coverage = [{ n: it.source, u: it.url }, ...(it.sources ?? [])];
  const mapBox = h("div", {});
  const el = $("#detail");
  put(el,
    h("div", { class: "detail-top" }, h("span", {}, `${it.source} · ${ago(it.date)} ago`), h("button", { class: "icon-btn", "aria-label": "Close details", onclick: closeDetail }, svg(ICON.close))),
    h("h2", {}, it.title),
    it.brief ? h("p", { class: "brief" }, it.brief) : null,
    h("div", { class: "cta" },
      h("a", { class: "btn", href: safeUrl(it.url), target: "_blank", rel: "noopener", onclick: () => markRead(it) }, "Read the article", svg(ICON.arrow)),
      h("button", { class: "btn line", onclick: () => openEmail([it]) }, "Email this"),
      h("button", { class: "btn ghost", onclick: () => { toggleSaved(it); openDetail(it); } }, saved[it.id] ? "Saved" : "Save")),
    cap ? h("div", { class: "headline-fact" }, h("strong", {}, cap), h("span", {}, f?.capacity_mw ? "project capacity" : "mentioned in the headline")) : null,
    h("h3", {}, f ? "Project sheet" : "At a glance"),
    h("dl", { class: "facts" }, rows),
    f ? null : h("p", { class: "note" }, data.mode === "ai"
      ? "A full project sheet (owners, grid connection, auction and price) is researched each day for the leading wind project stories."
      : "Full project sheets (owners, grid connection, auction and price) appear here once the AI editor is switched on."),
    mapBox,
    h("h3", {}, coverage.length > 1 ? `Coverage · ${coverage.length} outlets` : "Source"),
    h("ul", { class: "coverage" }, coverage.map((s) => h("li", {}, h("a", { href: safeUrl(s.u), target: "_blank", rel: "noopener" }, s.n), h("span", {}, "Open ↗")))),
    f?.sources?.length ? [h("h3", {}, "Project sheet sources"), h("ul", { class: "coverage" }, f.sources.map((s) => h("li", {}, h("a", { href: safeUrl(s.url), target: "_blank", rel: "noopener" }, s.title || s.url), h("span", {}, "Open ↗"))))] : null,
  );
  el.hidden = false; $("#scrim").hidden = false; el.scrollTop = 0; el.focus();

  world ??= await fetch("world.json").then((r) => r.json()).catch(() => ({}));
  const names = (it.countries ?? []).filter((c) => world[c]);
  const point = f?.lat != null && f?.lon != null ? [((f.lon + 180) / 360) * 1000, ((90 - f.lat) / 180) * 500] : null;
  const centre = point ?? (names.length ? world[names[0]].c : null);
  if (!centre) return;
  const w = point ? 190 : 300, hh = w * 0.56;
  const x = Math.max(0, Math.min(1000 - w, centre[0] - w / 2)), y = Math.max(0, Math.min(500 - hh, centre[1] - hh / 2));
  const t = document.createElement("template");
  t.innerHTML = `<svg viewBox="${x.toFixed(1)} ${y.toFixed(1)} ${w} ${hh.toFixed(1)}" role="img"></svg>`;
  const s = t.content.firstChild;
  s.setAttribute("aria-label", `Map: ${[f?.location, ...names].filter(Boolean).join(", ")}`);
  const NS = "http://www.w3.org/2000/svg";
  for (const [name, c] of Object.entries(world)) {
    const p = document.createElementNS(NS, "path");
    p.setAttribute("d", c.d);
    if (names.includes(name) || f?.country === name) p.setAttribute("class", "on");
    s.append(p);
  }
  if (point) for (const [cls, r] of [["pulse", w / 22], ["pin", w / 70]]) {
    const c = document.createElementNS(NS, "circle");
    c.setAttribute("cx", point[0]); c.setAttribute("cy", point[1]); c.setAttribute("r", r); c.setAttribute("class", cls);
    s.append(c);
  }
  put(mapBox, h("h3", {}, "Where"), h("div", { class: "map" }, s),
    h("p", { class: "map-cap" }, point ? `${[f.location, f.country].filter(Boolean).join(", ")}${cap ? ` · ${cap}` : ""}` : names.join(", ")));
}

// ---------- data ----------
let lastLoad = 0;
async function load(manual) {
  lastLoad = Date.now();
  const btn = $("#refresh");
  btn.classList.add("spin");
  try {
    const res = await fetch(`data/news.json?t=${Math.floor(Date.now() / 6e4)}`, { cache: "no-store" });
    if (!res.ok) throw new Error(res.status);
    const next = await res.json();
    const changed = next.generated !== data.generated;
    data = next;
    renderEdition();
    if (changed) render();
    else if (manual) $("#status").textContent = "You're up to date. " + $("#status").textContent;
  } catch {
    if (!data.generated) {
      $("#list").replaceChildren(h("li", { class: "empty" }, h("h3", {}, "Couldn't load today's stories"), h("p", {}, "Check your connection and try again."), h("button", { class: "btn", onclick: () => load(true) }, "Try again")));
    } else if (manual) $("#status").textContent = "Offline: showing the last edition downloaded.";
  } finally {
    setTimeout(() => btn.classList.remove("spin"), 400);
  }
}
function clearAll() { state.f = {}; state.q = ""; state.limit = prefs.topN; render(); }

// ---------- wiring ----------
if (location.hash.length > 1) decodeState(location.hash.slice(1));
else if (prefs.startWith === "last") decodeState(store.get("state", ""));
else { state.tab = prefs.startTab; state.range = prefs.startRange; const v = views.find((x) => x.name === prefs.startWith); if (v) state.f = structuredClone(v.f); }
for (const b of document.querySelectorAll(".tabs button")) b.addEventListener("click", () => { state.tab = b.dataset.tab; state.limit = prefs.topN; render(); });
for (const b of document.querySelectorAll(".range button")) b.addEventListener("click", () => { state.range = +b.dataset.range; state.limit = prefs.topN; render(); });
let qTimer;
$("#q").addEventListener("input", (e) => { clearTimeout(qTimer); qTimer = setTimeout(() => { state.q = e.target.value.trim(); state.limit = prefs.topN; render(); }, 140); });
$("#clear").addEventListener("click", clearAll);
$("#more").addEventListener("click", () => { state.limit += prefs.topN; renderList(); });
$("#refresh").addEventListener("click", () => load(true));
$("#scrim").addEventListener("click", closeDetail);
$("#saveViewBtn").addEventListener("click", () => { $("#saveView").hidden = false; $("#saveViewBtn").hidden = true; $("#viewName").focus(); });
$("#saveView").addEventListener("submit", (e) => {
  e.preventDefault();
  const name = $("#viewName").value.trim();
  if (!name) return;
  views.push({ name, f: structuredClone(state.f) });
  store.set("views", views);
  $("#viewName").value = ""; $("#saveView").hidden = true;
  render();
});
const setFilters = (open) => { $("#filters").classList.toggle("open", open); $("#filtersToggle").setAttribute("aria-expanded", open); document.body.style.overflow = open ? "hidden" : ""; };
$("#filtersToggle").addEventListener("click", () => setFilters(true));
$("#closeFilters").addEventListener("click", () => setFilters(false));
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") { closeDetail(); setFilters(false); if (document.activeElement === $("#q")) $("#q").blur(); }
  else if (e.key === "/" && !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) { e.preventDefault(); $("#q").focus(); }
});
window.addEventListener("hashchange", () => { decodeState(location.hash.slice(1)); render(); });

let installEvt;
window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); installEvt = e; $("#install").hidden = false; });
$("#install").addEventListener("click", async () => { await installEvt?.prompt(); $("#install").hidden = true; });
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});

$("#settingsBtn").addEventListener("click", openSettings);
$("#emailTop").addEventListener("click", () => openEmail(visible().slice(0, prefs.mailCount)));
render();
load().then(() => store.set("lastVisit", Date.now()));
setInterval(() => { if (!document.hidden && prefs.refreshMin && Date.now() - lastLoad >= prefs.refreshMin * 6e4 - 5e3) load(); }, 6e4);
document.addEventListener("visibilitychange", () => { if (!document.hidden && data.generated && Date.now() - Date.parse(data.generated) > 20 * 6e4) load(); });
setInterval(renderEdition, 6e4);

// ---------- toast ----------
let toastTimer;
function toast(msg) { const t = $("#toast"); t.textContent = msg; t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => (t.hidden = true), 2600); }

// ---------- email ----------
function buildEmail(items) {
  const date = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  const subject = prefs.mailSubject.replaceAll("{date}", date).replaceAll("{count}", items.length);
  const esc = (x) => String(x).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const groups = prefs.mailGroup ? [...Map.groupBy(items, (it) => it.segment)] : [["", items]];
  let text = prefs.mailGreeting.trim() + "\n\n", html = `<p>${esc(prefs.mailGreeting.trim()).replace(/\n/g, "<br>")}</p>`, n = 0;
  for (const [name, list] of groups) {
    if (name) { text += name.toUpperCase() + "\n\n"; html += `<p><b>${esc(name)}</b></p>`; }
    html += `<ol start="${n + 1}">`;
    for (const it of list) {
      n++;
      const src = prefs.mailSource ? ` (${it.source})` : "";
      const brief = prefs.mailBriefs && it.brief ? it.brief : "";
      text += `${n}. ${it.title}${src}\n${brief ? "   " + brief + "\n" : ""}   ${it.url}\n\n`;
      html += `<li><a href="${esc(safeUrl(it.url))}">${esc(it.title)}</a>${esc(src)}${brief ? `<br>${esc(brief)}` : ""}</li>`;
    }
    html += "</ol>";
  }
  text += prefs.mailSignoff.trim(); html += `<p>${esc(prefs.mailSignoff.trim()).replace(/\n/g, "<br>")}</p>`;
  return { subject, text, html };
}
async function copyEmail(mail) {
  try {
    if (window.ClipboardItem) await navigator.clipboard.write([new ClipboardItem({ "text/html": new Blob([mail.html], { type: "text/html" }), "text/plain": new Blob([mail.text], { type: "text/plain" }) })]);
    else await navigator.clipboard.writeText(mail.text);
    return true;
  } catch { try { await navigator.clipboard.writeText(mail.text); return true; } catch { return false; } }
}
function openEmail(items) {
  if (!items.length) return toast("No stories to email. Pick some with the envelope icon.");
  lastFocus = document.activeElement;
  const mail = buildEmail(items);
  const el = $("#detail");
  el.classList.add("settings");
  put(el,
    h("div", { class: "detail-top" }, h("span", {}, `${items.length} ${items.length === 1 ? "story" : "stories"}`), h("button", { class: "icon-btn", "aria-label": "Close", onclick: closeDetail }, svg(ICON.close))),
    h("h2", {}, "Email brief"),
    h("p", { class: "brief" }, "Copy keeps the headlines as clickable links when you paste into Outlook, Gmail or Apple Mail."),
    h("div", { class: "cta" },
      h("button", { class: "btn", onclick: async () => toast((await copyEmail(mail)) ? "Email copied. Paste it into a new message." : "Couldn't copy. Select the text below instead.") }, "Copy email"),
      h("button", { class: "btn line", onclick: async () => {
        const head = `mailto:${encodeURIComponent(prefs.mailTo)}?${prefs.mailCc ? `cc=${encodeURIComponent(prefs.mailCc)}&` : ""}subject=${encodeURIComponent(mail.subject)}`;
        const full = `${head}&body=${encodeURIComponent(mail.text)}`;
        if (full.length < 1900) location.href = full;
        else { await copyEmail(mail); location.href = head; toast("Email app opened. The text is copied: paste it into the message."); }
      } }, "Open in email app"),
      h("button", { class: "btn ghost", onclick: openSettings }, "Email settings")),
    h("h3", {}, "Subject"), h("div", { class: "preview" }, mail.subject),
    h("h3", {}, "Message"), h("div", { class: "preview", style: "max-height:none" }, mail.text));
  el.hidden = false; $("#scrim").hidden = false; el.scrollTop = 0; el.focus();
}
function renderTray() {
  const t = $("#tray");
  t.hidden = !picked.size;
  if (!picked.size) return;
  put(t, h("b", {}, `${picked.size} selected`),
    h("button", { class: "btn small", onclick: () => openEmail([...picked.values()]) }, "Prepare email"),
    h("button", { class: "btn small ghost", onclick: () => { picked.clear(); renderList(); renderTray(); } }, "Clear"));
}

// ---------- settings ----------
function openSettings() {
  lastFocus = document.activeElement;
  const el = $("#detail");
  el.classList.add("settings");
  const save = (k, v) => { prefs[k] = v; const { _wc, _wco, _ms, _mw, ...clean } = prefs; store.set("prefs", clean); applyPrefs(); state.limit = prefs.topN; render(); };
  const sel = (k, label, opts, hint) => h("div", { class: "set" }, h("label", { for: "p-" + k }, label, hint ? h("small", {}, hint) : null),
    h("select", { id: "p-" + k, onchange: (e) => save(k, typeof PREF_DEFAULTS[k] === "number" ? +e.target.value : e.target.value) }, opts.map(([v, t]) => h("option", { value: v, selected: String(prefs[k]) === String(v) }, t))));
  const sw = (k, label, hint) => { const b = h("button", { class: "switch", role: "switch", "aria-checked": String(!!prefs[k]), "aria-label": label, onclick: () => { save(k, !prefs[k]); b.setAttribute("aria-checked", String(prefs[k])); } }); return h("div", { class: "set" }, h("div", { class: "lab" }, label, hint ? h("small", {}, hint) : null), b); };
  const txt = (k, label, hint, ph, area) => h("div", { class: "set wide" }, h("label", { for: "p-" + k }, label, hint ? h("small", {}, hint) : null),
    area ? h("textarea", { id: "p-" + k, placeholder: ph, onchange: (e) => save(k, e.target.value) }, prefs[k]) : h("input", { id: "p-" + k, type: "text", value: prefs[k], placeholder: ph, onchange: (e) => save(k, e.target.value) }));
  const group = (title, hint, ...rows) => h("section", { class: "set-group" }, h("h3", {}, title), hint ? h("p", {}, hint) : null, rows);
  const markets = FACETS[0].order;
  put(el,
    h("div", { class: "detail-top" }, h("span", {}, "Saved on this device"), h("button", { class: "icon-btn", "aria-label": "Close settings", onclick: closeDetail }, svg(ICON.close))),
    h("h2", {}, "Settings"),
    group("Appearance", null,
      sel("theme", "Theme", [["system", "Match my device"], ["light", "Light"], ["dark", "Dark"]]),
      sel("size", "Text size", [["compact", "Small"], ["normal", "Standard"], ["large", "Large"]]),
      sel("density", "Spacing", [["comfortable", "Comfortable"], ["compact", "Compact, more stories per screen"]]),
      sw("briefs", "Show summaries", "The one-line brief under each headline.")),
    group("Your briefing", "What you see when you open WindBrief.",
      sel("startWith", "Open with", [["last", "Where I left off"], ["clean", "Everything, no filters"], ...views.map((v) => [v.name, `My view: ${v.name}`])]),
      sel("startTab", "First list", [["brief", "Top stories"], ["latest", "Latest"]], "Used when not opening where you left off."),
      sel("startRange", "Time range", [[24, "Last 24 hours"], [48, "Last 48 hours"], [168, "Last 7 days"]]),
      sel("topN", "Stories in the top list", [[10, "10"], [20, "20"], [30, "30"], [50, "50"]]),
      sel("refreshMin", "Check for new stories", [[5, "Every 5 minutes"], [10, "Every 10 minutes"], [30, "Every 30 minutes"], [0, "Only when I press Refresh"]])),
    group("Watchlist", "Stories about these rank higher and carry a Watchlist mark.",
      txt("watchCountries", "Countries", "Separate with commas.", "United Kingdom, Taiwan, Poland"),
      txt("watchCompanies", "Companies and projects", "Also matched against headlines.", "Ørsted, Vestas, Hornsea")),
    group("Leave out", "Hidden everywhere except Saved.",
      h("div", { class: "set wide" }, h("div", { class: "lab" }, "Markets to hide"), h("div", { class: "checks" }, markets.map((m) => { const b = h("button", { class: "chip", "aria-pressed": String(prefs.hideMarkets.includes(m)), onclick: () => { const cur = new Set(prefs.hideMarkets); cur.has(m) ? cur.delete(m) : cur.add(m); save("hideMarkets", [...cur]); b.setAttribute("aria-pressed", String(cur.has(m))); } }, m); return b; }))),
      txt("mutedSources", "Sources to mute", "Exact outlet names, separated by commas.", "Example Daily, Another Outlet"),
      txt("mutedWords", "Words to mute", "Headlines containing any of these are hidden.", "sponsored, webinar"),
      sel("minScore", "Minimum importance", [[0, "Show everything"], [40, "Skip minor items"], [55, "Solid industry news and above"], [70, "Major stories only"]]),
      sw("hideRead", "Hide stories I've opened")),
    group("Reading", null,
      sw("newTab", "Open articles in a new tab")),
    group("Email", "Used by Email brief and by the envelope on each story.",
      txt("mailTo", "Send to", "One or more addresses, separated by commas. Stays on this device.", "name@company.com"),
      txt("mailCc", "Cc", null, ""),
      txt("mailSubject", "Subject", "{date} and {count} are filled in for you.", ""),
      txt("mailGreeting", "Opening lines", null, "", true),
      txt("mailSignoff", "Sign-off", "Add your name and title here.", "", true),
      sel("mailCount", "Stories in the quick brief", [[5, "Top 5"], [10, "Top 10"], [15, "Top 15"], [20, "Top 20"]], "Follows the filters you have on."),
      sw("mailBriefs", "Include summaries"),
      sw("mailSource", "Name the outlet"),
      sw("mailGroup", "Group by market")),
    group("Your data", "Views, saved stories and settings live in this browser only.",
      h("div", { class: "set-actions" },
        h("button", { class: "btn line", onclick: () => { const { _wc, _wco, _ms, _mw, ...clean } = prefs; const blob = new Blob([JSON.stringify({ prefs: clean, views, saved }, null, 2)], { type: "application/json" }); const a = h("a", { href: URL.createObjectURL(blob), download: "windbrief-backup.json" }); a.click(); URL.revokeObjectURL(a.href); } }, "Download backup"),
        h("button", { class: "btn line", onclick: () => { const inp = h("input", { type: "file", accept: "application/json", onchange: async () => { try { const b = JSON.parse(await inp.files[0].text()); if (b.prefs) { prefs = { ...PREF_DEFAULTS, ...b.prefs }; store.set("prefs", b.prefs); } if (Array.isArray(b.views)) { views = b.views; store.set("views", views); } if (b.saved) { saved = b.saved; store.set("saved", saved); } applyPrefs(); render(); openSettings(); toast("Backup restored."); } catch { toast("That file isn't a WindBrief backup."); } } }); inp.click(); } }, "Restore backup"),
        h("button", { class: "btn line", onclick: () => { read = new Set(); store.set("read", []); render(); toast("Reading history cleared."); } }, "Clear reading history"),
        h("button", { class: "btn line", onclick: () => { if (!confirm("Reset all settings to their defaults? Saved stories and views are kept.")) return; prefs = { ...PREF_DEFAULTS }; store.set("prefs", {}); applyPrefs(); render(); openSettings(); } }, "Reset settings"))));
  el.hidden = false; $("#scrim").hidden = false; el.scrollTop = 0; el.focus();
}
