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
const ICON = { star: "M10 2.8l2.2 4.6 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5L2.8 8.1l5-.7z", arrow: "M4 10h12M11 5l5 5-5 5", close: "M5 5l10 10M15 5L5 15" };
const store = {
  get: (k, d) => { try { return JSON.parse(localStorage.getItem("wb." + k)) ?? d; } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem("wb." + k, JSON.stringify(v)); } catch {} },
};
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
const state = { tab: "brief", range: 24, q: "", f: {}, limit: 30 };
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
const eff = (it) => it.score + Math.min(12, 3 * ((it.n ?? 1) - 1)) - Math.min(ageH(it), 72) * 0.25;
function matches(it, skip) {
  if (state.tab !== "saved" && ageH(it) > state.range) return false;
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
const pool = () => (state.tab === "saved" ? Object.values(saved) : data.items);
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
  state.limit = 30;
  render();
}
function setOnly(key, value) {
  state.f[key] = [value];
  state.limit = 30;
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
    h("button", { class: "chip", "aria-pressed": String(sameF(v.f, state.f)), onclick: () => { state.f = sameF(v.f, state.f) ? {} : structuredClone(v.f); state.limit = 30; render(); } },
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
  return h("li", { class: `story${lead ? " lead" : ""}${read.has(it.id) ? " read" : ""}`, id: "s-" + it.id },
    h("div", {},
      h("div", { class: "rank", "aria-hidden": "true" }, state.tab === "brief" ? i + 1 : ""),
      state.tab !== "brief" ? h("div", { class: "when" }, ago(it.date)) : null),
    h("div", {},
      h("h3", {}, h("a", { href: safeUrl(it.url), target: "_blank", rel: "noopener", onclick: () => markRead(it), onauxclick: () => markRead(it) }, it.title)),
      it.brief ? h("p", { class: "brief" }, it.brief) : null,
      h("div", { class: "meta" },
        h("span", { class: "src" }, it.source),
        (it.n ?? 1) > 1 ? h("span", {}, `+${it.n - 1} more`) : null,
        h("span", { class: "sep" }), h("span", {}, isNew ? "New · " : "", ago(it.date) + " ago"),
        cap ? [h("span", { class: "sep" }), h("span", { class: "cap" }, cap)] : null,
        h("span", { class: "sep" }), ...tags.flatMap((t, j) => (j ? [h("span", { class: "sep" }), t] : [t])),
        h("button", { class: "more-info", onclick: () => openDetail(it) }, "More info", svg(ICON.arrow)))),
    h("div", { class: "acts" },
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
async function load(manual) {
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
function clearAll() { state.f = {}; state.q = ""; state.limit = 30; render(); }

// ---------- wiring ----------
decodeState(location.hash.slice(1) || store.get("state", ""));
for (const b of document.querySelectorAll(".tabs button")) b.addEventListener("click", () => { state.tab = b.dataset.tab; state.limit = 30; render(); });
for (const b of document.querySelectorAll(".range button")) b.addEventListener("click", () => { state.range = +b.dataset.range; state.limit = 30; render(); });
let qTimer;
$("#q").addEventListener("input", (e) => { clearTimeout(qTimer); qTimer = setTimeout(() => { state.q = e.target.value.trim(); state.limit = 30; render(); }, 140); });
$("#clear").addEventListener("click", clearAll);
$("#more").addEventListener("click", () => { state.limit += 30; renderList(); });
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

render();
load().then(() => store.set("lastVisit", Date.now()));
setInterval(() => { if (!document.hidden) load(); }, 10 * 6e4);
document.addEventListener("visibilitychange", () => { if (!document.hidden && data.generated && Date.now() - Date.parse(data.generated) > 20 * 6e4) load(); });
setInterval(renderEdition, 6e4);
