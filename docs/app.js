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
const ICON = { mail: "M3 5.5h14v9H3zM3.5 6l6.5 5 6.5-5", star: "M10 2.8l2.2 4.6 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5L2.8 8.1l5-.7z", arrow: "M4 10h12M11 5l5 5-5 5", chev: "M5 7.5l5 5 5-5", close: "M5 5l10 10M15 5L5 15" };
const store = {
  get: (k, d) => { try { return JSON.parse(localStorage.getItem("wb." + k)) ?? d; } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem("wb." + k, JSON.stringify(v)); } catch {} },
};
const PREF_DEFAULTS = {
  theme: "system", size: "normal", density: "comfortable", briefs: true,
  where: true, thumbs: true, glance: true, rowLinks: true, hideTabs: [],
  startTab: "brief", startRange: 24, startWith: "last", topN: 30, refreshMin: 10,
  hideMarkets: [], watchCountries: "", watchCompanies: "", mutedSources: "", mutedWords: "", minScore: 0,
  newTab: true, hideRead: false, trLang: "en",
  accent: "teal", heads: "serif", weights: {}, fresh: 0.25, favBoost: 18, hiWords: "",
  rows: "closed", notify: true, notifyOnly: "all", tabBadge: true, sigLevel: 2, sigTeaser: true,
};
let prefs = { ...PREF_DEFAULTS, ...store.get("prefs", {}) };
const listOf = (str) => String(str ?? "").split(/[,;\n]/).map((x) => x.trim().toLowerCase()).filter(Boolean);
function applyPrefs() {
  const r = document.documentElement;
  prefs.theme === "system" ? delete r.dataset.theme : (r.dataset.theme = prefs.theme);
  prefs.size === "normal" ? delete r.dataset.size : (r.dataset.size = prefs.size);
  r.dataset.density = prefs.density; r.dataset.briefs = prefs.briefs ? "on" : "off";
  r.dataset.where = prefs.where ? "on" : "off"; r.dataset.thumbs = prefs.thumbs ? "on" : "off"; r.dataset.rowlinks = prefs.rowLinks ? "on" : "off";
  for (const b of document.querySelectorAll(".tabs button[data-tab]")) b.hidden = (prefs.hideTabs ?? []).includes(b.dataset.tab);
  prefs._wc = listOf(prefs.watchCountries); prefs._wco = listOf(prefs.watchCompanies);
  prefs._ms = listOf(prefs.mutedSources); prefs._mw = listOf(prefs.mutedWords);
  prefs.accent === "teal" ? delete r.dataset.accent : (r.dataset.accent = prefs.accent);
  prefs.heads === "serif" ? delete r.dataset.heads : (r.dataset.heads = prefs.heads);
  const hw = listOf(prefs.hiWords).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  prefs._hi = hw.length ? new RegExp(`(${hw.join("|")})`, "gi") : null;
  prefs.weights ??= {};
}
const cleanPrefs = () => Object.fromEntries(Object.entries(prefs).filter(([k]) => !k.startsWith("_")));
// Headline with the reader's own highlight words marked.
const titleOf = (t) => (prefs._hi ? t.split(prefs._hi).map((part, i) => (i % 2 ? h("mark", {}, part) : part)) : t);
const onWatch = (it) => (it.countries ?? []).some((c) => prefs._wc.includes(c.toLowerCase())) || (it.companies ?? []).some((c) => prefs._wco.includes(c.toLowerCase())) || (prefs._wco.length && prefs._wco.some((w) => it.title.toLowerCase().includes(w)));
const allowed = (it) => !prefs.hideMarkets.includes(it.segment) && it.score >= prefs.minScore && !prefs._ms.includes(it.source.toLowerCase()) && !prefs._mw.some((w) => it.title.toLowerCase().includes(w));
const safeUrl = (u) => (/^https?:\/\//i.test(u ?? "") ? u : "#");
const LANGS = { es: "Spanish", pt: "Portuguese", fr: "French", de: "German", it: "Italian", nl: "Dutch", da: "Danish", sv: "Swedish", no: "Norwegian", pl: "Polish", tr: "Turkish", ja: "Japanese", ko: "Korean", "zh-TW": "Chinese", "zh-CN": "Chinese", vi: "Vietnamese", fi: "Finnish", el: "Greek", ro: "Romanian", cs: "Czech", hu: "Hungarian", uk: "Ukrainian", id: "Indonesian", th: "Thai", hi: "Hindi", ar: "Arabic" };
// Non-English articles open already translated to English.
const enUrl = (u, lang) => (lang && /^https?:\/\//i.test(u ?? "") && !u.includes("news.google.com") ? `https://translate.google.com/translate?sl=auto&tl=en&u=${encodeURIComponent(u)}` : safeUrl(u));
const TR_LANGS = [["en", "English"], ["es", "Español"], ["fr", "Français"], ["pt", "Português"], ["de", "Deutsch"], ["it", "Italiano"]];
// A full translated copy of the article page, in the language chosen in Settings or next to the button.
const trUrl = (u) => (/^https?:\/\//i.test(u ?? "") && !u.includes("news.google.com") ? `https://translate.google.com/translate?sl=auto&tl=${prefs.trLang || "en"}&u=${encodeURIComponent(u)}` : null);
const linkOf = (it) => (it.lang && (prefs.trLang || "en") === "en" ? enUrl(it.url, it.lang) : safeUrl(it.url));
const srcName = (it) => (it.srcEn ? `${it.source} (${it.srcEn})` : it.source);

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
const TAB_NAMES = [["brief", "Top stories"], ["latest", "Latest"], ["signals", "Signals"], ["policy", "Policy & law"], ["ministries", "Ministries"], ["grids", "Grids"], ["electrification", "Electrification"], ["auctions", "Auctions"], ["data", "Data"], ["map", "Map"], ["saved", "Saved"]];
const POLICY = ["Policy & regulation", "Auctions & tenders", "Legal & permitting"];
const hay = (it) => `${it.title} ${it.brief ?? ""}`;
// Desks: tabs that each follow one subject across every market.
const DESKS = {
  policy: { about: "on policy, legislation, auctions and permitting", test: (it) => POLICY.includes(it.topic) || /\b(law|act|bill|decree|legislation|regulation|parliament|senate|congress|directive|amendment|ruling|court)\b/i.test(it.title) },
  ministries: { about: "on energy ministries, ministers and regulators", test: (it) => /\b(energy|climate|power|electricity|environment)\s+(minist\w+|secretary|department|commissioner|regulator|agency|czar)|\bminist\w+\s+(of|for)\s+(energy|power|climate|electricity|economy|industry)|department of energy|\bDOE\b|\bDESNZ\b|\bBOEM\b|\bFERC\b|\bMETI\b|\bMNRE\b|reshuffle|cabinet|\b(appoint\w*|named|sworn in|resign\w*|steps down|takes over|new (head|chief|minister|secretary|commissioner))\b.*\b(energy|minist\w+|regulator|agency|department)|\b(energy|minist\w+|regulator|agency|department)\b.*\b(appoint\w*|named|sworn in|resign\w*|steps down|takes over)\b/i.test(hay(it)) },
  grids: { about: "on power grids and transmission", test: (it) => it.segment === "Grid" || it.topic === "Grid & markets" || /\b(grid|grids|transmission|interconnector|substation|TSO|curtailment|curtailed|HVDC|power lines?|connection queue|export cable)\b/i.test(hay(it)) },
  electrification: { about: "on electrification and power demand", test: (it) => /\b(electrif\w+|heat pumps?|electric vehicles?|EVs|EV charging|EV (sales|market|adoption)|charging (network|stations?|points?)|data cent(er|re)s?|electricity demand|power demand|load growth|electric (heating|trucks?|buses|arc)|green steel)\b/i.test(hay(it)) },
};
const SEG_DOT = { "Offshore wind": "s-off", "Floating wind": "s-flo", "Onshore wind": "s-on", "Wind (general)": "s-wind" };

let data = { items: [], generated: null, mode: "keywords" };
let world = null;
applyPrefs();
const state = { tab: "brief", range: 24, q: "", f: {}, limit: prefs.topN };
const expanded = new Set();
let read = new Set(store.get("read", []));
let saved = store.get("saved", {});
// Followed subjects: a project, a company or any words. Everything new about each one gathers under Saved.
let follows = store.get("follows", []);
const followKey = (t) => t.trim().toLowerCase().replace(/\s+/g, " ");
const isFollowed = (t) => follows.some((f) => followKey(f.t) === followKey(t));
function toggleFollow(t) {
  t = t.trim().replace(/\s+/g, " "); if (t.length < 2) return;
  follows = isFollowed(t) ? follows.filter((f) => followKey(f.t) !== followKey(t)) : [{ t, at: Date.now(), seen: Date.now() }, ...follows].slice(0, 40);
  store.set("follows", follows); toast(isFollowed(t) ? `Following ${t}. Find it under Saved.` : `No longer following ${t}`);
}
const followHay = (it) => `${it.title} ${it.brief ?? ""} ${it.facts?.project ?? ""} ${(it.companies ?? []).join(" ")} ${(it.countries ?? []).join(" ")}`.toLowerCase();
function followHits(f) {
  const ws = followKey(f.t).split(" ");
  return data.items.filter((it) => { const hy = followHay(it); return ws.every((w) => hy.includes(w)); }).sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
}
const followNew = () => (data.items?.length ? follows.reduce((n, f) => n + followHits(f).filter((it) => Date.parse(it.date) > (f.seen ?? f.at)).length, 0) : 0);
function followBlock() {
  const add = h("input", { type: "search", placeholder: "Follow a project, company or subject…", "aria-label": "Follow a project, company or subject", enterkeyhint: "done" });
  const form = h("form", { class: "fw-add", onsubmit: (e) => { e.preventDefault(); if (add.value.trim().length > 1 && !isFollowed(add.value)) toggleFollow(add.value); renderList(); } }, add);
  const blocks = follows.map((f) => {
    const hits = followHits(f), since = f.seen ?? f.at, fresh = hits.filter((it) => Date.parse(it.date) > since).length, open = followBlock.open === followKey(f.t);
    return h("section", { class: "fw" },
      h("header", {},
        h("h3", {}, f.t), fresh ? h("span", { class: "new-tag" }, `${fresh} new`) : null,
        h("span", { class: "fw-n" }, hits.length ? `${hits.length} ${hits.length === 1 ? "story" : "stories"} this week` : "Nothing this week"),
        h("button", { class: "link", onclick: () => { toggleFollow(f.t); renderList(); } }, "Unfollow")),
      hits.length ? h("ol", {}, hits.slice(0, open ? 40 : 3).map((it) => h("li", { class: Date.parse(it.date) > since ? "is-new" : "" },
        h("time", {}, ago(it.date)), h("a", { href: safeUrl(it.url), onclick: (e) => { e.preventDefault(); openDetail(it); } }, it.title), h("span", { class: "fw-src" }, srcName(it))))) : null,
      hits.length > 3 ? h("button", { class: "link", onclick: () => { followBlock.open = open ? null : followKey(f.t); renderList(); } }, open ? "Show fewer" : `Show all ${hits.length}`) : null);
  });
  const seenAt = Date.now();
  setTimeout(() => { for (const f of follows) f.seen = seenAt; store.set("follows", follows); }, 0);
  return h("li", { class: "follows" }, h("div", { class: "fw-head" }, h("h2", {}, "Following"), form),
    follows.length ? blocks : h("p", { class: "fw-none" }, "Follow a project or a company from any story, or type one here. Everything new about it gathers in this place."));
}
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
  state.tab = TAB_NAMES.some(([k]) => k === p.get("tab")) ? p.get("tab") : "brief";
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
const eff = (it) => it.score + Math.min(24, 5 * ((it.n ?? 1) - 1)) - Math.min(ageH(it), 72) * prefs.fresh + (onWatch(it) ? prefs.favBoost : 0) + (it.g === 2 ? 40 : it.g ? 8 : 0) + 14 * ((prefs.weights[it.topic] ?? 0) + (prefs.weights[it.segment] ?? 0));
function matches(it, skip) {
  if (state.tab !== "saved" && (ageH(it) > state.range || (prefs.hideRead && read.has(it.id)))) return false;
  if (state.q) {
    const hay = `${it.title} ${it.brief ?? ""} ${it.source} ${(it.companies ?? []).join(" ")} ${(it.countries ?? []).join(" ")}`.toLowerCase();
    if (!state.q.toLowerCase().split(/\s+/).every((w) => hay.includes(w))) return false;
  }
  if (DESKS[state.tab] && !DESKS[state.tab].test(it)) return false;
  for (const fc of FACETS) {
    if (fc.key === skip) continue;
    const want = state.f[fc.key];
    if (want?.length && !fc.get(it).some((v) => want.includes(v))) return false;
  }
  return true;
}
const pool = () => (state.tab === "saved" ? Object.values(saved) : data.items.filter(allowed));
// One country should not fill the front page: each further story from it has to clear a higher bar.
function spread(list) {
  const head = list.slice(0, 160).map((it) => ({ it, e: eff(it) })), seen = new Map(), out = [];
  while (head.length) {
    let best = 0, bv = -Infinity;
    for (let i = 0; i < head.length; i++) { const c = head[i].it.countries?.[0], v = head[i].e - Math.min(24, 7 * (seen.get(c) ?? 0)); if (v > bv) { bv = v; best = i; } if (head[i].e <= bv) break; }
    const [p] = head.splice(best, 1), c = p.it.countries?.[0];
    if (c) seen.set(c, (seen.get(c) ?? 0) + 1);
    out.push(p.it);
  }
  return out.concat(list.slice(160));
}
function visible() {
  const list = pool().filter((it) => matches(it));
  if (state.tab === "brief" || !!DESKS[state.tab] || state.tab === "map") list.sort((a, b) => eff(b) - eff(a));
  if (state.tab === "brief" && !state.f.country?.length && !state.q) return spread(list);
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
  for (const b of document.querySelectorAll(".tabs button[data-tab]")) b.setAttribute("aria-selected", b.dataset.tab === state.tab);
  for (const b of document.querySelectorAll(".range button")) b.setAttribute("aria-pressed", +b.dataset.range === state.range);
  $(".range").hidden = state.tab === "saved";
  const nSaved = Object.keys(saved).length;
  const nFw = state.tab === "saved" ? 0 : followNew();
  $("#savedCount").textContent = nFw ? `${nFw} new` : nSaved ? nSaved : "";
  $("#savedCount").classList.toggle("hot", !!nFw);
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

const favs = () => String(prefs.watchCountries ?? "").split(",").map((x) => x.trim()).filter(Boolean);
const isFav = (c) => prefs._wc.includes(c.toLowerCase());
function toggleFav(c) {
  const list = favs(), on = isFav(c);
  prefs.watchCountries = (on ? list.filter((x) => x.toLowerCase() !== c.toLowerCase()) : [...list, c]).join(", ");
  store.set("prefs", cleanPrefs()); applyPrefs(); render();
  toast(on ? `${c} removed from your favourites.` : `${c} added to your favourites. Its stories now rank higher.`);
}
const placeOf = (it) => ((it.countries ?? []).length ? it.countries.slice(0, 3).join(" · ") : it.region && it.region !== "Global" ? it.region : "International");
const kicker = (it) => h("p", { class: "where" }, (it.countries ?? []).length
  ? it.countries.slice(0, 3).flatMap((c, j) => [j ? " · " : null, h("button", { title: `Open the ${c} brief`, onclick: () => openCountry(c) }, isFav(c) ? "★ " : null, c)])
  : placeOf(it), (it.countries ?? []).length > 3 ? ` +${it.countries.length - 3}` : null);
const folded = new Set(["region", "country", "company", "source"]);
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
    const shut = folded.has(fc.key);
    const head = h("h3", {}, h("button", { class: "fold", "aria-expanded": String(!shut), onclick: () => { shut ? folded.delete(fc.key) : folded.add(fc.key); renderFacets(); } }, fc.label, sel.length ? h("span", { class: "picked" }, String(sel.length)) : null, h("span", { class: "chev", "aria-hidden": "true" })));
    if (shut) return h("section", { class: "facet shut" }, head);
    const open = expanded.has(fc.key);
    const shown = open ? opts : opts.slice(0, Math.max(cap, sel.length));
    return h("section", { class: "facet" },
      head,
      h("ul", {}, shown.map(([v, n]) => h("li", {}, h("button", { class: "opt" + (n ? "" : " zero"), "aria-pressed": String(sel.includes(v)), onclick: () => toggle(fc.key, v) },
        h("span", { class: "box" }), fc.key === "segment" ? h("span", { class: "dot " + (SEG_DOT[v] ?? "") }) : null,
        h("span", { class: "name" }, v), h("span", { class: "n" }, n))))),
      opts.length > cap ? h("button", { class: "link", onclick: () => { open ? expanded.delete(fc.key) : expanded.add(fc.key); renderFacets(); } }, open ? "Show fewer" : `Show all ${opts.length}`) : null);
  });
  $("#facets").replaceChildren(...blocks.filter(Boolean));
}

const opened = new Set(); let allOpen = null;
const isOpen = (it) => (allOpen ?? prefs.rows === "open") ? !opened.has("c" + it.id) : opened.has("o" + it.id);
function toggleRow(it, li, btn) {
  const now = !li.classList.contains("open"), base = allOpen ?? prefs.rows === "open";
  opened.delete("o" + it.id); opened.delete("c" + it.id);
  if (now !== base) opened.add((now ? "o" : "c") + it.id);
  li.classList.toggle("open", now); btn.setAttribute("aria-expanded", String(now)); btn.title = now ? "Close" : "Open: summary, picture and links";
}
function storyRow(it, i) {
  const ranked = state.tab === "brief" || !!DESKS[state.tab];
  const lead = state.tab === "brief" && i === 0 && !activeCount();
  const cap = capacity(it);
  const tags = [
    h("button", { class: "tag", onclick: () => setOnly("segment", it.segment) }, h("span", { class: "dot " + (SEG_DOT[it.segment] ?? "") }), it.segment),
    it.topic !== "Other" ? h("button", { class: "tag", onclick: () => setOnly("topic", it.topic) }, it.topic) : null,
  ].filter(Boolean);
  const isNew = isFresh(it), hours = (Date.now() - Date.parse(it.date)) / 36e5, hot = hours < 3 ? " hot" : hours < 12 ? " warm" : "";
  const pic = it.img && prefs.thumbs ? h("img", { class: "thumb", src: it.img, alt: "", loading: "lazy", referrerpolicy: "no-referrer", onclick: () => openDetail(it) }) : null;
  if (pic) pic.onerror = () => pic.remove();
  const open = isOpen(it);
  const fold = h("button", { class: "icon-btn fold", "aria-expanded": String(open), "aria-label": "Open or close this story", title: open ? "Close" : "Open: summary, picture and links" }, svg(ICON.chev));
  fold.onclick = () => toggleRow(it, fold.closest("li"), fold);
  return h("li", { class: `story${open ? " open" : ""}${lead ? " lead" : ""}${read.has(it.id) ? " read" : ""}${onWatch(it) ? " watch" : ""}${justIn.has(it.id) ? " just" : ""}${ranked ? "" : " timed"}`, id: "s-" + it.id },
    h("div", {},
      h("div", { class: "rank", "aria-hidden": "true" }, ranked ? i + 1 : ""),
      !ranked ? h("div", { class: "when" + hot }, ago(it.date)) : null),
    h("div", {},
      kicker(it),
      h("h3", {}, h("a", { href: safeUrl(it.url), onclick: (e) => { if (e.metaKey || e.ctrlKey) return markRead(it); e.preventDefault(); openDetail(it); }, onauxclick: () => markRead(it) }, titleOf(it.title))),
      it.brief ? h("p", { class: "brief" }, it.brief) : null,
      h("div", { class: "meta" },
        h("span", { class: "src" }, srcName(it)),
        it.lang ? h("span", { class: "lang", title: it.orig ?? "" }, `Translated from ${LANGS[it.lang] ?? it.lang}`) : null,
        (it.n ?? 1) > 1 ? h("span", {}, `+${it.n - 1} more`) : null,
        ranked ? [h("span", { class: "sep" }), isNew ? h("span", { class: "new-tag" }, "New") : null, h("span", { class: "ago" + hot }, ago(it.date) + " ago")] : null,
        cap ? [h("span", { class: "sep" }), h("span", { class: "cap" }, cap)] : null,
        h("span", { class: "x tags" }, h("span", { class: "sep" }), ...tags.flatMap((t, j) => (j ? [h("span", { class: "sep" }), t] : [t]))),
        h("span", { class: "push x" },
          h("a", { class: "copy-one", href: safeUrl(it.url), target: "_blank", rel: "noopener", onclick: () => markRead(it) }, "Open original"),
          trUrl(it.url) ? h("a", { class: "copy-one tr", href: trUrl(it.url), target: "_blank", rel: "noopener", onclick: () => markRead(it) }, "Translate") : null,
))),
    h("div", { class: "acts" }, pic, fold,
      h("button", { class: "icon-btn", "aria-pressed": String(!!saved[it.id]), "aria-label": saved[it.id] ? "Remove from saved" : "Save story", title: saved[it.id] ? "Remove from saved" : "Save story", onclick: () => toggleSaved(it) }, svg(ICON.star))));
}

const justIn = new Set();
const isFresh = (it) => justIn.has(it.id) || lastVisit && Date.parse(it.date) > lastVisit && !read.has(it.id);
function renderList() {
  const every = visible(), fresh = state.tab === "saved" ? [] : every.filter(isFresh);
  if (!fresh.length) state.onlyNew = false;
  const all = state.onlyNew ? fresh : every;
  const shown = all.slice(0, state.limit);
  { const b = $("#openAll"), on = allOpen ?? prefs.rows === "open"; if (b) { b.textContent = on ? "Close all" : "Open all"; b.setAttribute("aria-pressed", String(on)); } }
  const rangeTxt = state.range === 168 ? "7 days" : `${state.range} hours`;
  $("#status").textContent = !data.generated ? "" :
    state.tab === "saved" ? (all.length ? `${all.length} saved ${all.length === 1 ? "story" : "stories"}` : "") :
    all.length ? `${state.tab === "brief" || !!DESKS[state.tab] ? `Top ${Math.min(shown.length, all.length)} of ${all.length}` : all.length} ${all.length === 1 ? "story" : "stories"} from the last ${rangeTxt}${DESKS[state.tab] ? " " + DESKS[state.tab].about : ""}${state.tab === "brief" || !!DESKS[state.tab] ? ", ranked by importance" : ""}` : "";
  if (!data.generated) return $("#list").replaceChildren(...Array.from({ length: 6 }, () => h("li", { class: "skeleton" })));
  if (!$("#bigmap")) { if (!sessionStorage.getItem("wb.reloaded")) { sessionStorage.setItem("wb.reloaded", "1"); location.reload(); } return; }
  $("#bigmap").hidden = state.tab !== "map";
  for (const b of document.querySelectorAll(".mode button")) b.setAttribute("aria-pressed", String((b.dataset.mode === "map") === (state.tab === "map")));
  document.querySelector(".tabs").hidden = state.tab === "map";
  { const oa = $("#openAll"); if (oa) oa.style.display = state.tab === "map" ? "none" : ""; }
  const cur = document.querySelector('.tabs [aria-selected="true"]'), strip = cur?.parentElement;
  if (cur && strip.scrollWidth > strip.clientWidth) strip.scrollTo({ left: cur.offsetLeft - strip.clientWidth / 2 + cur.offsetWidth / 2, behavior: "smooth" });
  document.documentElement.dataset.view = ["auctions", "signals", "data"].includes(state.tab) ? state.tab : "";
  { const dd = $("#dataDesk"); if (dd) dd.hidden = state.tab !== "data"; }
  if (state.tab === "data") { $("#more").hidden = true; $("#list").replaceChildren(); return renderData(); }
  if (state.tab === "auctions") { $("#more").hidden = true; return renderAuctions(); }
  if (state.tab === "signals") { $("#more").hidden = true; return renderSignals(); }
  if (state.tab === "map") { $("#more").hidden = true; return renderBigMap(all); }
  const fwBlock = state.tab === "saved" && !activeCount() && !state.q ? followBlock() : null;
  if (!all.length) {
    const empty = fwBlock ? (follows.length ? null : h("li", { class: "empty" }, h("h3", {}, "Nothing saved yet"), h("p", {}, "Use the star on any story to keep it here. Saved stories stay on this device even after they leave the weekly feed."))) : state.tab === "saved" && !activeCount()
      ? h("li", { class: "empty" }, h("h3", {}, "Nothing saved yet"), h("p", {}, "Use the star on any story to keep it here. Saved stories stay on this device even after they leave the weekly feed."))
      : h("li", { class: "empty" }, h("h3", {}, "No stories match these filters"),
          h("p", {}, state.range < 168 && state.tab !== "saved" ? `Nothing in the last ${rangeTxt}. Widen the time range or drop a filter.` : "Try removing a filter or two."),
          state.range < 168 && state.tab !== "saved" ? h("button", { class: "btn", onclick: () => { state.range = 168; render(); } }, "Search the last 7 days") : h("button", { class: "btn", onclick: clearAll }, "Clear all filters"));
    $("#list").replaceChildren(...[fwBlock, empty].filter(Boolean));
  } else $("#list").replaceChildren(...[fwBlock, fwBlock ? h("li", { class: "fw-sep" }, h("h2", {}, "Saved stories")) : null, fresh.length ? h("li", { class: "newbar" }, h("span", {}, h("b", {}, String(fresh.length)), ` new ${fresh.length === 1 ? "story" : "stories"} since your last visit`),
    h("button", { class: "link", onclick: () => { state.onlyNew = !state.onlyNew; state.limit = prefs.topN; renderList(); } }, state.onlyNew ? "Show everything" : "Show only the new ones")) : null,
    state.tab !== "saved" && prefs.glance ? glance(all) : null, ...shown.map(storyRow)].filter(Boolean));
  $("#more").hidden = all.length <= state.limit;
}

// A few figures that sum up what is on screen.
function glance(all) {
  const tally = (get) => { const m = new Map(); for (const it of all) for (const v of get(it)) if (v && v !== "Other") m.set(v, (m.get(v) ?? 0) + 1); return [...m].sort((a, b) => b[1] - a[1]); };
  const places = tally((it) => it.countries ?? []), topics = tally((it) => [it.topic]), firms = tally((it) => it.companies ?? []);
  const seen = new Set(); let mw = 0;
  for (const it of all) { const k = it.facts?.project ?? it.id, v = mwOf(it); if (v && v <= 5000 && !seen.has(k)) { seen.add(k); mw += v; } }
  const fig = (v, l) => h("div", {}, h("strong", {}, v), h("span", {}, l));
  const row = (label, list, key) => list.length ? h("p", {}, h("span", { class: "gl" }, label), list.slice(0, 4).flatMap(([n, c], j) => [j ? ", " : null, h("button", { onclick: () => setOnly(key, n) }, n), h("i", {}, ` ${c}`)])) : null;
  return h("li", { class: "glance" },
    h("div", { class: "figs" }, fig(String(all.length), all.length === 1 ? "story" : "stories"), fig(String(places.length), "countries"), mw ? fig(mw >= 1000 ? `${(mw / 1000).toFixed(1)} GW` : `${Math.round(mw)} MW`, "in named projects") : null),
    h("div", { class: "rows" }, favs().length ? h("p", {}, h("span", { class: "gl" }, "Favourites"), favs().flatMap((c, j) => [j ? ", " : null, h("button", { onclick: () => openCountry(c) }, `★ ${c}`), h("i", {}, ` ${all.filter((it) => (it.countries ?? []).some((x) => x.toLowerCase() === c.toLowerCase())).length}`)])) : null, row("Most active", places, "country"), row("Mostly about", topics, "topic"), row("In the news", firms, "company"), teaser()));
}

// One line on the front page that points at the Signals tab.
function teaser() {
  if (!prefs.sigTeaser || (prefs.hideTabs ?? []).includes("signals")) return null;
  const top = signals().spikes.slice(0, 3);
  return top.length ? h("p", { class: "sig-tease" }, h("span", { class: "gl" }, "Unusual today"), top.flatMap((x, j) => [j ? ", " : null, h("button", { onclick: () => { state.tab = "signals"; render(); scrollTo({ top: 0 }); } }, x.name), h("i", {}, ` ×${x.ratio >= 10 ? Math.round(x.ratio) : x.ratio.toFixed(1)}`)])) : null;
}

let offline = false;
function renderEdition() {
  if (!data.generated) return;
  const day = new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
  const mins = (Date.now() - Date.parse(data.generated)) / 6e4;
  const [cls, label] = offline ? ["off", "Offline"] : mins < 60 ? ["ok", "Up to date"] : ["late", "Update overdue"];
  $("#edition").replaceChildren(h("span", { class: `live ${cls}`, title: offline ? "No connection: showing the last edition downloaded." : "Sources are re-read every 15 minutes. This page checks for a new edition on its own." }, h("i", { "aria-hidden": "true" }), label),
    h("span", { class: "upd" }, ` · updated ${ago(data.generated)} ago`), h("span", { class: "day" }, " · ", h("b", {}, day)), h("button", { class: "link upd-now", onclick: () => load(true) }, "Update now"));
  $("#footInfo").textContent = `${data.items.length} stories from the last 7 days, gathered from ${data.sourcesTotal ?? "many"} feeds and searches and refreshed around the clock. ${data.mode === "ai" ? "Ranked, tagged and summarised by an AI editor." : "Ranked and tagged automatically by keyword."}`;
}

// ---------- detail panel ----------
let lastFocus = null;
function closeDetail() {
  if ($("#detail").hidden) return;
  detailMap?.remove(); detailMap = null;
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
    row("Operator", f.operator);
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

  const coverage = [{ n: it.source, u: it.url, l: it.lang }, ...(it.sources ?? [])];
  const mapBox = h("div", {});
  const el = $("#detail");
  const about = [];
  const arow = (k, v) => { if (v) about.push(h("dt", {}, k), h("dd", {}, v)); };
  arow("Published", new Date(it.date).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }));
  arow("Outlet", srcName(it));
  arow("Original language", it.lang ? `${LANGS[it.lang] ?? it.lang}, translated to English` : "English");
  arow("Original headline", it.lang ? it.orig : null);
  arow("Coverage", coverage.length > 1 ? `${coverage.length} outlets carry this story` : "One outlet so far");
  arow("Importance", `${Math.round(it.score)} / 100${onWatch(it) ? " · on your watchlist" : ""}`);
  arow("Capacity in headline", !f?.capacity_mw ? cap : null);
  const pic = it.img ? h("img", { class: "pic", src: it.img, alt: "", loading: "lazy", referrerpolicy: "no-referrer" }) : null;
  if (pic) pic.onerror = () => pic.remove();
  mapBox.className = "sec sec-where";
  // Key points: the summary sentence by sentence, then the hard facts of the project.
  const points = (it.brief ?? "").replace(/…$/, "").split(/(?<=[.!?。])\s+(?=[A-Z0-9“"'‘(\[])/).map((x) => x.trim()).filter((x) => x.length > 25).slice(0, 4);
  if (f) {
    if (f.capacity_mw) points.push(`${f.project}: ${f.capacity_mw.toLocaleString("en-GB")} MW${f.technology ? `, ${f.technology.toLowerCase()}` : ""}${f.status ? `, ${f.status.toLowerCase()}` : ""}.`);
    if (f.owners?.length) points.push(`Owned by ${f.owners.map((o) => o.name + (o.stake ? ` (${o.stake})` : "")).join(", ")}${f.operator ? `; operated by ${f.operator}` : ""}.`);
    if (f.location || f.country) points.push(`Located in ${[...(f.location ?? "").split(/,\s*/).filter((x) => x && !/^(offshore|onshore)$/i.test(x)), f.country].filter((x, i, a) => x && a.indexOf(x) === i).join(", ")}${f.commissioning ? `; start ${f.commissioning}` : ""}.`);
  } else if (cap) points.push(`Capacity mentioned in the headline: ${cap}.`);
  if (it.x) {
    const figs = [...(it.x.cap ?? []), ...(it.x.money ?? []), it.x.turbines ? `${it.x.turbines} turbines` : null].filter(Boolean);
    if (figs.length) points.push(`Figures in the article: ${figs.join(", ")}.`);
    if (it.x.firms?.length) points.push(`Companies named: ${it.x.firms.join(", ")}.`);
    if (it.x.years?.length) points.push(`Dates it looks ahead to: ${it.x.years.join(", ")}.`);
  }
  if (coverage.length > 1) points.push(`Also reported by ${coverage.slice(1, 4).map((c) => c.n).join(", ")}${coverage.length > 4 ? ` and ${coverage.length - 4} more` : ""}.`);
  put(el,
    h("div", { class: "detail-top" }, h("span", {}, `${srcName(it)} · ${ago(it.date)} ago`), h("button", { class: "icon-btn", "aria-label": "Close details", onclick: closeDetail }, svg(ICON.close))),
    kicker(it),
    h("h2", {}, it.title),
    it.lang ? h("p", { class: "orig" }, `Translated from ${LANGS[it.lang] ?? it.lang}. Original: `, h("a", { href: safeUrl(it.url), target: "_blank", rel: "noopener" }, it.orig ?? "open")) : null,
    pic,
    points.length ? h("section", { class: "sec sec-points" }, h("h3", {}, "Key points"), h("ul", { class: "points" }, points.map((x) => h("li", {}, x)))) : null,
    h("div", { class: "cta" },
      h("a", { class: it.lang ? "btn line" : "btn", href: safeUrl(it.url), target: "_blank", rel: "noopener", onclick: () => markRead(it) }, "Open original", svg(ICON.arrow)),
      trUrl(it.url) ? h("a", { class: it.lang ? "btn" : "btn line", id: "trBtn", href: trUrl(it.url), target: "_blank", rel: "noopener", onclick: () => markRead(it) }, "Translate") : h("span", { class: "btn line off", title: "The publisher link for this story is still being resolved. Try again in half an hour." }, "Translate soon"),
      h("select", { class: "tr-lang", "aria-label": "Translate to", onchange: (e) => { prefs.trLang = e.target.value; store.set("prefs", cleanPrefs()); const b = $("#trBtn"); if (b) b.href = trUrl(it.url); render(); } }, TR_LANGS.map(([v, n]) => h("option", { value: v, selected: v === (prefs.trLang || "en") ? "" : null }, n))),
      h("button", { class: "btn line", onclick: () => openGallery(it) }, "Gallery"),
      h("details", { class: "menu" }, h("summary", { class: "btn line" }, "Share"),
        h("div", { class: "menu-items" },
          h("button", { onclick: () => copyBullets([it]) }, h("b", {}, "Copy as bullet point")),
          h("button", { onclick: () => shareOne("mail", it) }, h("b", {}, "Email draft")),
          h("button", { onclick: () => shareOne("wa", it) }, h("b", {}, "WhatsApp")))),
      h("button", { class: "btn ghost", onclick: () => { toggleSaved(it); openDetail(it); } }, saved[it.id] ? "Saved" : "Save")),
    (() => { const subj = [...new Set([f?.project, ...(it.companies ?? [])].filter((x) => x && x.length > 1))].slice(0, 4);
      return subj.length ? h("p", { class: "fw-pick" }, h("span", {}, "Follow"), subj.map((s) => { const b = h("button", { class: "chip", "aria-pressed": String(isFollowed(s)), title: "Gather everything new about this under Saved", onclick: () => { toggleFollow(s); b.setAttribute("aria-pressed", String(isFollowed(s))); } }, s); return b; })) : null; })(),
    mapBox,
    h("section", { class: "sec sec-sheet" },
      h("h3", {}, f ? "Project sheet" : "At a glance"),
      cap && f?.capacity_mw ? h("div", { class: "headline-fact" }, h("strong", {}, cap), h("span", {}, "project capacity")) : null,
      h("dl", { class: "facts" }, rows),
      h("p", { class: "note" }, f ? (f.origin ? `Project data from ${f.origin}; it may lag behind the news.` : "Project data researched on the web.")
        : "No public project record was matched to this story yet.")),
    h("section", { class: "sec sec-about" }, h("h3", {}, "About this story"), h("dl", { class: "facts" }, about)),
    h("section", { class: "sec sec-src" },
      h("h3", {}, coverage.length > 1 ? `Coverage · ${coverage.length} outlets` : "Source"),
      h("ul", { class: "coverage" }, coverage.map((s) => h("li", {}, h("a", { href: enUrl(s.u, s.l), target: "_blank", rel: "noopener" }, s === coverage[0] ? srcName(it) : s.n), h("span", {}, s.l ? "Open in English ↗" : "Open ↗")))),
      f?.sources?.length ? [h("h3", {}, "Project sheet sources"), h("ul", { class: "coverage" }, f.sources.map((s) => h("li", {}, h("a", { href: safeUrl(s.url), target: "_blank", rel: "noopener" }, s.title), h("span", {}, "Open ↗"))))] : null),
  );
  el.hidden = false; $("#scrim").hidden = false; el.scrollTop = 0; el.focus();

  const loc = await locate(it);
  if (!loc || $("#detail").hidden) return;
  const L = await leaflet();
  const box = h("div", { class: "lmap" });
  put(mapBox, h("h3", {}, "Where"), box,
    h("p", { class: "map-cap" }, `${loc.label}${cap ? ` · ${cap}` : ""}${loc.level === "site" ? "" : loc.level === "region" ? " · region named in the headline, not the exact site" : " · country only; no site located yet"}`));
  const map = L.map(box, { scrollWheelZoom: true }).setView([loc.lat, loc.lon], { site: 8, region: 6, country: 4 }[loc.level]);
  tiles(L, map);
  marker(L, loc, it).addTo(map);
  detailMap?.remove(); detailMap = map;
}

// ---------- maps ----------
let leafletP, detailMap, bigMap;
function leaflet() {
  return (leafletP ??= new Promise((ok, fail) => {
    document.head.append(h("link", { rel: "stylesheet", href: "vendor/leaflet.css" }));
    const sc = h("script", { src: "vendor/leaflet.js" });
    sc.onload = () => ok(window.L); sc.onerror = fail;
    document.head.append(sc);
  }));
}
// Map backgrounds: a quiet one by default so pins and titles read first; the layers button offers the rest.
const tiles = (L, map) => {
  const osm = '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors', esri = "https://server.arcgisonline.com/ArcGIS/rest/services";
  const bases = {
    Clean: L.layerGroup([L.tileLayer(`${esri}/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}`, { maxZoom: 16, attribution: "Map &copy; Esri, HERE, Garmin, OpenStreetMap contributors" }), L.tileLayer(`${esri}/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}`, { maxZoom: 16 })]),
    "No labels": L.tileLayer(`${esri}/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}`, { maxZoom: 16, attribution: "Map &copy; Esri, HERE, Garmin, OpenStreetMap contributors" }),
    Detailed: L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 18, attribution: osm }),
    Satellite: L.tileLayer(`${esri}/World_Imagery/MapServer/tile/{z}/{y}/{x}`, { maxZoom: 18, attribution: "Imagery &copy; Esri, Maxar, Earthstar Geographics" }),
  };
  const pick = bases[store.get("mapBase", "Clean")] ? store.get("mapBase", "Clean") : "Clean";
  bases[pick].addTo(map);
  map.getContainer().classList.toggle("sat", pick === "Satellite");
  L.control.layers(bases, null, { position: "topright", collapsed: true }).addTo(map);
  map.on("baselayerchange", (e) => { store.set("mapBase", e.name); map.getContainer().classList.toggle("sat", e.name === "Satellite"); });
};
async function locate(it) {
  const f = it.facts;
  if (f?.lat != null && f?.lon != null) return { lat: f.lat, lon: f.lon, level: "site", label: [f.project, f.location, f.country].filter(Boolean).slice(0, 2).join(", ") };
  if (it.geo) return { lat: it.geo.lat, lon: it.geo.lon, level: "region", label: it.geo.label };
  world ??= await fetch("world.json").then((r) => r.json()).catch(() => ({}));
  const c = (it.countries ?? []).find((n) => world[n]);
  return c ? { lat: 90 - (world[c].c[1] / 500) * 180, lon: (world[c].c[0] / 1000) * 360 - 180, level: "country", label: c } : null;
}
const mwOf = (it) => { if (it.facts?.capacity_mw) return it.facts.capacity_mw; const m = it.title.match(/(\d+(?:[.,]\d+)?)\s?-?\s?(GW|MW)\b/i); return m ? parseFloat(m[1].replace(",", ".")) * (/GW/i.test(m[2]) ? 1000 : 1) : 0; };
// One emblem per subject, so the map reads at a glance.
const THEMES = {
  offshore: { label: "Offshore wind", d: "M12 11v7M12 11l-1-7 1-1 1 1-1 7zM12 11l6 4.2.4 1.2-1.3.2-5.1-5.6zM12 11l-6 4.2-.4 1.2 1.3.2 5.1-5.6zM3 21c1.5-1.2 3-1.2 4.5 0s3 1.2 4.5 0 3-1.2 4.5 0 3 1.2 4.5 0" },
  floating: { label: "Floating wind", d: "M12 10v6M12 10l-1-6 1-1 1 1-1 6zM12 10l5.4 3.8.4 1.1-1.2.2-4.6-5.1zM12 10l-5.4 3.8-.4 1.1 1.2.2 4.6-5.1zM8 16h8l-1.5 2.5h-5zM3 21.5c1.5-1 3-1 4.5 0s3 1 4.5 0 3-1 4.5 0 3 1 4.5 0" },
  onshore: { label: "Onshore wind", d: "M12 12v9M9 21h6M12 12l-1-8 1-1 1 1-1 8zM12 12l6.6 4.6.4 1.2-1.3.2-5.7-6zM12 12l-6.6 4.6-.4 1.2 1.3.2 5.7-6z" },
  solar: { label: "Solar", d: "M12 8a4 4 0 100 8 4 4 0 000-8zM12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8" },
  storage: { label: "Storage", d: "M3.5 8h14.5v8H3.5zM18 10.5h2.5v3H18M11.5 9.5l-2.5 3h3.5l-2.5 3" },
  hydrogen: { label: "Hydrogen", d: "M12 3c3.6 4.3 6 7.3 6 10.5a6 6 0 01-12 0C6 10.3 8.4 7.3 12 3zM9.5 14a2.5 2.5 0 002.5 2.5" },
  grid: { label: "Grids", d: "M9 21l3-18 3 18M7.5 8h9M5.5 12.5h13M10 16.5h4M7.5 8l-2 4.5M16.5 8l2 4.5" },
  policy: { label: "Policy & law", d: "M3.5 9.5L12 4l8.5 5.5M5 9.5h14M7 9.5v7.5M12 9.5v7.5M17 9.5v7.5M5 17h14M3.5 20.5h17" },
  auction: { label: "Auctions & tenders", d: "M13.5 4.5l5 5M9.5 8.5l5 5M11.5 6.5l5 5M12 11l-7.5 7.5 1.5 1.5L13.5 12.5M14 20.5h6.5" },
  finance: { label: "Finance & deals", d: "M12 3.5a8.5 8.5 0 100 17 8.5 8.5 0 000-17zM14.5 9.3c-.5-.9-1.4-1.3-2.5-1.3-1.5 0-2.6.8-2.6 2s1 1.7 2.6 2 2.7.8 2.7 2.1-1.2 2-2.7 2c-1.2 0-2.2-.5-2.7-1.4M12 6.5V8M12 16.1v1.4" },
  general: { label: "Renewables", d: "M5 19C5 10.5 10 6 19 5c0 9-5 14-14 14zM5 19l8.5-8.5" },
};
function themeOf(it) {
  if (/Policy|Legal/.test(it.topic)) return "policy";
  if (/Auction/.test(it.topic)) return "auction";
  const seg = it.segment ?? "";
  if (/Floating/.test(seg)) return "floating";
  if (/Offshore/.test(seg) || (/Wind/.test(seg) && /offshore/i.test(`${it.title} ${it.facts?.technology ?? ""}`))) return "offshore";
  if (/Wind/.test(seg)) return "onshore";
  if (/Solar/.test(seg)) return "solar";
  if (/Storage/.test(seg)) return "storage";
  if (/Hydrogen/.test(seg)) return "hydrogen";
  if (/Grid/.test(seg)) return "grid";
  if (/Finance/.test(it.topic)) return "finance";
  return "general";
}
const emblem = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${THEMES[k].d}"/></svg>`;
function marker(L, loc, it) {
  const k = themeOf(it), mw = mwOf(it);
  const size = loc.level === "country" ? 24 : Math.round(Math.min(46, 28 + Math.sqrt(mw) / 4.5));
  return L.marker([loc.lat, loc.lon], {
    icon: L.divIcon({ className: `pin t-${k} lv-${loc.level}`, html: `<span>${emblem(k)}</span>`, iconSize: [size, size], iconAnchor: [size / 2, size / 2], tooltipAnchor: [0, -size / 2] }),
    zIndexOffset: (loc.level === "site" ? 2000 : loc.level === "region" ? 1000 : 0) + Math.round(Math.sqrt(mw)), keyboard: true, title: it.title, alt: `${THEMES[k].label}: ${it.title}`,
  });
}
let globeP, bigPins = [], globeTip;
function maplibre() {
  return (globeP ??= new Promise((ok, fail) => {
    document.head.append(h("link", { rel: "stylesheet", href: "vendor/maplibre-gl.css" }));
    const sc = h("script", { src: "vendor/maplibre-gl.js" });
    sc.onload = () => ok(window.maplibregl); sc.onerror = fail;
    document.head.append(sc);
  }));
}
const GLOBE_BASES = (() => {
  const esri = "https://server.arcgisonline.com/ArcGIS/rest/services", e = "Map © Esri, HERE, Garmin, OpenStreetMap contributors";
  return {
    Clean: { tiles: [`${esri}/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}`, `${esri}/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}`], max: 16, by: e },
    "No labels": { tiles: [`${esri}/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}`], max: 16, by: e },
    Detailed: { tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"], max: 18, by: "© OpenStreetMap contributors" },
    Satellite: { tiles: [`${esri}/World_Imagery/MapServer/tile/{z}/{y}/{x}`], max: 18, by: "Imagery © Esri, Maxar, Earthstar Geographics" },
  };
})();
const darkNow = () => { const t = document.documentElement.dataset.theme; return t ? t === "dark" : matchMedia("(prefers-color-scheme: dark)").matches; };
function globeStyle(name) {
  const b = GLOBE_BASES[name], sources = {}, layers = [];
  b.tiles.forEach((t, i) => { sources["b" + i] = { type: "raster", tiles: [t], tileSize: 256, maxzoom: b.max, attribution: i ? "" : b.by }; layers.push({ id: "b" + i, type: "raster", source: "b" + i }); });
  return { version: 8, projection: { type: "globe" }, sources, layers, sky: { "atmosphere-blend": darkNow() && name !== "Satellite" ? 0 : ["interpolate", ["linear"], ["zoom"], 0, 1, 4, 1, 6, 0] }, light: { anchor: "map", position: [1.5, 90, 80] } };
}
async function renderBigMap(all) {
  const gl = await maplibre(), box = $("#bigmap");
  if (!bigMap) {
    const base = GLOBE_BASES[store.get("mapBase", "Clean")] ? store.get("mapBase", "Clean") : "Clean";
    bigMap = new gl.Map({ container: box, style: globeStyle(base), center: [8, 30], zoom: 1.6, minZoom: 0.6, maxZoom: 17, attributionControl: { compact: true }, dragRotate: false, pitchWithRotate: false, touchPitch: false });
    bigMap.touchZoomRotate.disableRotation();
    bigMap.addControl(new gl.NavigationControl({ showCompass: false }), "top-left");
    box.classList.toggle("sat", base === "Satellite");
    // Layers button, same choices as before.
    const menu = h("div", { class: "globe-menu", hidden: true }, Object.keys(GLOBE_BASES).map((n) => h("button", { "aria-pressed": String(n === base), onclick: (e) => {
      store.set("mapBase", n); bigMap.setStyle(globeStyle(n)); box.classList.toggle("sat", n === "Satellite");
      for (const b of menu.children) b.setAttribute("aria-pressed", String(b === e.currentTarget)); menu.hidden = true; } }, n)));
    const lay = h("div", { class: "globe-layers" }, h("button", { class: "globe-lay", "aria-label": "Map layers", title: "Map layers", onclick: () => (menu.hidden = !menu.hidden) }), menu);
    lay.firstChild.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 3 8l9 5 9-5-9-5zM3 12l9 5 9-5M3 16l9 5 9-5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    box.append(lay);
    globeTip = h("div", { class: "leaflet-tooltip globe-tip", hidden: true }); box.append(globeTip);
    // A slow turn until the first touch, so it reads as a globe at once.
    let spin = !matchMedia("(prefers-reduced-motion: reduce)").matches, last = 0;
    for (const ev of ["pointerdown", "wheel", "keydown", "touchstart"]) box.addEventListener(ev, () => (spin = false), { once: true, passive: true });
    const turn = (t) => { if (!spin) return; if (last && !box.hidden && !document.hidden) { const c = bigMap.getCenter(); bigMap.setCenter([c.lng + Math.min(t - last, 60) * 0.004, c.lat]); } last = t; requestAnimationFrame(turn); };
    bigMap.once("load", () => requestAnimationFrame(turn));
  }
  for (const m of bigPins) m.remove();
  bigPins = [];
  let n = 0;
  const seenSpot = new Map(), used = new Map();
  for (const it of all.slice(0, 250)) {
    const loc = await locate(it);
    if (!loc) continue;
    // Fan out stories that share a spot so none hides another.
    const key = `${loc.lat.toFixed(1)},${loc.lon.toFixed(1)}`, k = seenSpot.get(key) ?? 0;
    seenSpot.set(key, k + 1);
    const spread = loc.level === "site" ? 0.05 : loc.level === "region" ? 0.5 : 1.6;
    const lat = loc.lat + Math.sin(k * 2.4) * spread * Math.sqrt(k), lon = loc.lon + Math.cos(k * 2.4) * spread * Math.sqrt(k) * 1.4;
    const th = themeOf(it), mw = mwOf(it), cap = capacity(it);
    const size = loc.level === "country" ? 24 : Math.round(Math.min(46, 28 + Math.sqrt(mw) / 4.5));
    const el = h("button", { class: `pin t-${th} lv-${loc.level}`, "aria-label": `${THEMES[th].label}: ${it.title}`, onclick: (e) => { e.stopPropagation(); openDetail(it); } });
    el.style.width = el.style.height = size + "px";
    el.style.zIndex = String((loc.level === "site" ? 2000 : loc.level === "region" ? 1000 : 0) + Math.round(Math.sqrt(mw)));
    el.innerHTML = `<span>${emblem(th)}</span>`;
    const show = () => { globeTip.replaceChildren(h("b", {}, it.title), h("span", {}, [cap, it.segment, loc.label].filter(Boolean).join(" · "))); const p = bigMap.project([lon, lat]); globeTip.style.left = p.x + "px"; globeTip.style.top = p.y - size / 2 - 8 + "px"; globeTip.hidden = false; };
    el.onmouseenter = el.onfocus = show; el.onmouseleave = el.onblur = () => (globeTip.hidden = true);
    bigPins.push(new gl.Marker({ element: el, opacityWhenCovered: "0" }).setLngLat([lon, lat]).addTo(bigMap));
    used.set(th, (used.get(th) ?? 0) + 1);
    n++;
  }
  setTimeout(() => bigMap.resize(), 50);
  const chip = (k) => { const e = h("span", { class: `lg t-${k}` }); e.innerHTML = `<i>${emblem(k)}</i>`; e.append(`${THEMES[k].label} `, h("b", {}, String(used.get(k)))); return e; };
  put($("#list"), h("li", { class: "map-legend" },
    h("div", { class: "lg-row" }, Object.keys(THEMES).filter((k) => used.has(k)).map(chip)),
    h("div", { class: "lg-row fine" },
      h("span", {}, h("i", { class: "k site" }), "Exact project site"), h("span", {}, h("i", { class: "k region" }), "Region named in the story"), h("span", {}, h("i", { class: "k country" }), "Country only"),
      h("span", {}, "Drag to turn the globe. Larger emblems mean more megawatts. Click one for the full sheet."))));
  $("#status").textContent = `${n} of ${all.length} stories placed on the globe`;
}

// ---------- data ----------
let lastLoad = 0, pendingNew = 0;
document.addEventListener("visibilitychange", () => { if (!document.hidden && pendingNew) { pendingNew = 0; document.title = "WindBrief"; } });
async function load(manual) {
  lastLoad = Date.now();
  const btn = $("#refresh");
  btn.classList.add("spin");
  try {
    const res = await fetch(`data/news.json?t=${Math.floor(Date.now() / 6e4)}`, { cache: "no-store" });
    if (!res.ok) throw new Error(res.status);
    const next = await res.json();
    const changed = next.generated !== data.generated;
    const had = new Set(data.items.map((it) => it.id)), added = had.size ? next.items.filter((it) => !had.has(it.id)).length : 0;
    if (added) for (const it of next.items) if (!had.has(it.id)) justIn.add(it.id);
    data = next; offline = false;
    const mine = prefs.notifyOnly === "fav" ? next.items.filter((it) => !had.has(it.id) && onWatch(it)).length : added;
    if (mine && !manual && prefs.notify) toast(prefs.notifyOnly === "fav" ? `${mine} new on your favourites` : `${added} new ${added === 1 ? "story" : "stories"} just in`, true);
    if (prefs.tabBadge && added && document.hidden) { pendingNew += added; document.title = `(${pendingNew}) WindBrief`; }
    if (manual && added) toast(`${added} new ${added === 1 ? "story" : "stories"} just in`, true);
    else if (manual) toast(changed ? (added ? "" : "Updated to the latest edition.") : (Date.now() - Date.parse(next.generated) < 36e5 ? `Up to date. Last edition ${ago(next.generated)} ago; sources are re-read every 15 minutes.` : `No newer edition yet. The last one is from ${ago(next.generated)} ago.`));
    // A publisher's own tagline is not a summary of the story.
    for (const it of data.items) if (it.brief && (it.brief.toLowerCase().startsWith((it.source ?? "\u0000").toLowerCase()) || /^[^.]{3,50} is (the|a|an) (only|leading|premier|world|global|independent|largest)/i.test(it.brief))) delete it.brief;
    renderEdition();
    if (changed) render();
    else if (manual && !$("#status").textContent.startsWith("You're up to date")) $("#status").textContent = "You're up to date. " + $("#status").textContent;
  } catch {
    offline = true; renderEdition();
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
for (const b of document.querySelectorAll(".tabs button[data-tab]")) b.addEventListener("click", () => { state.tab = b.dataset.tab; state.limit = prefs.topN; render(); });
for (const b of document.querySelectorAll(".mode button")) b.addEventListener("click", () => {
  if (b.dataset.mode === "map") { if (state.tab !== "map") state.newsTab = state.tab; state.tab = "map"; }
  else if (state.tab === "map") state.tab = state.newsTab ?? "brief";
  state.limit = prefs.topN; render();
});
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
$("#draftBtn")?.addEventListener("click", openDraft);
$("#changesBtn")?.addEventListener("click", openChanges);
$("#onePageBtn")?.addEventListener("click", openOnePage);
$("#copyAll")?.addEventListener("click", () => copyBullets(visible().slice(0, state.tab === "map" ? 250 : state.limit)));
$("#openAll")?.addEventListener("click", (e) => { allOpen = !(allOpen ?? prefs.rows === "open"); opened.clear(); e.currentTarget.textContent = allOpen ? "Close all" : "Open all"; e.currentTarget.setAttribute("aria-pressed", String(allOpen)); renderList(); });
$("#csv")?.addEventListener("click", () => downloadCsv(visible()));
render();
load().then(() => store.set("lastVisit", Date.now()));
setInterval(() => { if (!document.hidden && prefs.refreshMin && Date.now() - lastLoad >= prefs.refreshMin * 6e4 - 5e3) load(); }, 6e4);
document.addEventListener("visibilitychange", () => { if (!document.hidden && data.generated && Date.now() - Date.parse(data.generated) > 20 * 6e4) load(); });
setInterval(renderEdition, 6e4);

// ---------- written summary ----------
const factText = (it) => { const f = it.facts; if (!f) return ""; const own = (f.owners ?? []).map((o) => o.name + (o.stake ? ` ${o.stake}` : "")).join(", "); const bits = [f.capacity_mw ? `${f.capacity_mw.toLocaleString("en-GB")} MW` : "", f.status, [f.location, f.country].filter(Boolean).join(", "), own && `owners: ${own}`].filter(Boolean); return bits.length ? ` Project (${f.project}): ${bits.join("; ")}.` : ""; };
const SECTIONS = [
  ["Policy, auctions and permitting", (it) => POLICY.includes(it.topic)],
  ["Offshore and floating wind", (it) => /Offshore|Floating/.test(it.segment)],
  ["Onshore wind and the wider wind industry", (it) => /wind/i.test(it.segment)],
  ["Grid, storage and other renewables", () => true],
];
function writeSummary(items, links) {
  const day = new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const left = [...items], out = [`Wind energy brief · ${day}`, `${items.length} stories from the last ${state.range >= 168 ? "7 days" : state.range + " hours"}, most important first in each section.`];
  for (const [name, test] of SECTIONS) {
    const mine = left.filter(test);
    if (!mine.length) continue;
    for (const it of mine) left.splice(left.indexOf(it), 1);
    out.push("", name.toUpperCase());
    for (const it of mine) out.push(`• ${placeOf(it)}: ${it.title}.${it.brief ? " " + it.brief : ""}${factText(it)} (${srcName(it)}, ${dayOf(it)})${links ? "\n  " + linkOf(it) : ""}`);
  }
  return out.join("\n");
}
async function sendText(kind, subject, text) {
  if (kind === "copy") { try { await navigator.clipboard.writeText(text); toast("Copied."); } catch { toast("Couldn't copy. Your browser blocked the clipboard."); } return; }
  // Long texts do not fit in a link: copy them so they can be pasted into the new message.
  const long = encodeURIComponent(text).length > (kind === "mail" ? 1800 : 6000);
  if (long) { try { await navigator.clipboard.writeText(text); toast(kind === "mail" ? "Text copied. Paste it into the email that opens." : "Text copied. Paste it into the WhatsApp chat."); } catch {} }
  const url = kind === "mail" ? `mailto:?subject=${encodeURIComponent(subject)}${long ? "" : `&body=${encodeURIComponent(text)}`}` : `https://wa.me/?text=${encodeURIComponent(long ? subject : text)}`;
  if (kind === "mail") location.href = url; else window.open(url, "_blank", "noopener");
}
const shareOne = (kind, it) => sendText(kind, it.title, `${it.title}.${it.brief ? " " + it.brief : ""}${factText(it)} (${srcName(it)}, ${dayOf(it)})\n${linkOf(it)}`);
function openDraft() {
  lastFocus = document.activeElement;
  const el = $("#detail");
  el.classList.add("settings");
  let n = Math.min(prefs.topN, 20), links = true;
  const area = h("textarea", { class: "draft", rows: 18, "aria-label": "Summary text, editable" });
  const fill = () => { area.value = writeSummary(visible().slice(0, n), links); };
  const count = h("select", { onchange: (e) => { n = +e.target.value; fill(); } }, [5, 10, 20, 30].map((v) => h("option", { value: v, selected: v === n ? "" : null }, `${v} stories`)));
  const lk = h("input", { type: "checkbox", checked: "", onchange: (e) => { links = e.target.checked; fill(); } });
  const subject = () => area.value.split("\n")[0];
  put(el,
    h("div", { class: "detail-top" }, h("span", {}, "Written from the stories on screen"), h("button", { class: "icon-btn", "aria-label": "Close", onclick: closeDetail }, svg(ICON.close))),
    h("h2", {}, "Summary"),
    h("p", { class: "note" }, "Grouped by subject and ready to paste. Change the filters first to write about one market or country. You can edit the text before sending it."),
    h("div", { class: "draft-opts" }, count, h("label", {}, lk, " Include links")),
    area,
    h("div", { class: "cta" },
      h("button", { class: "btn", onclick: () => sendText("copy", "", area.value) }, "Copy"),
      h("button", { class: "btn line", onclick: () => sendText("mail", subject(), area.value) }, "Email draft"),
      h("button", { class: "btn line", onclick: () => sendText("wa", subject(), area.value) }, "WhatsApp")),
    h("p", { class: "note" }, "Email draft opens your own mail program with the text; nothing is sent until you press send there. WhatsApp opens the chat picker."));
  fill();
  el.hidden = false; $("#scrim").hidden = false; el.scrollTop = 0; el.focus();
}

// ---------- country brief ----------
// ---------- auctions ----------
const A_STAGES = [["Open", "Open now"], ["Result", "Results"], ["Planned", "Planned"], ["Halted", "Halted"], ["Rules", "Rule changes"], ["News", "Other news"]];
const aState = { stage: "", wind: false };
// ---------- signals ----------
// What stands out today, measured against each name's own recent record in the feed.
function signals() {
  const stamp = [data.generated, prefs.sigLevel, prefs.hideMarkets, prefs.minScore, prefs.fresh, JSON.stringify(prefs.weights)].join("|");
  if (signals.at === stamp) return signals.out;
  const items = data.items.filter(allowed), H = 36e5, now = Date.now();
  const span = Math.min(7, Math.max(...items.map((it) => (now - Date.parse(it.date)) / 864e5), 0)), base = Math.max(1, Math.min(6, Math.floor(span) - 1));
  const dims = [["country", "Country", (it) => it.countries ?? []], ["company", "Company", (it) => it.companies ?? []], ["topic", "Topic", (it) => (it.topic && it.topic !== "Other" ? [it.topic] : [])]];
  const spikes = [], fresh = [], quiet = [];
  // The feed itself grows when sources are added: take that out, so only a name's own rise counts.
  let tAll = 0, pAll = 0;
  for (const it of items) (now - Date.parse(it.date)) / H < 24 ? tAll++ : pAll++;
  const growth = Math.max(1, tAll / Math.max(pAll / base, 1));
  for (const [key, kind, get] of dims) {
    const m = new Map();
    for (const it of items) {
      const a = (now - Date.parse(it.date)) / H;
      for (const v of get(it)) {
        const e = m.get(v) ?? m.set(v, { name: v, key, kind, today: 0, prev: 0, two: 0, old: 0, lead: null, recent: null, last: null }).get(v);
        if (a < 24) { e.today++; if (!e.lead || eff(it) > eff(e.lead)) e.lead = it; } else e.prev++;
        if (a < 48) { e.two++; if (!e.recent || eff(it) > eff(e.recent)) e.recent = it; } else { e.old++; if (!e.last || it.date > e.last.date) e.last = it; }
      }
    }
    for (const e of m.values()) {
      e.usual = e.prev / base; e.ratio = e.today / Math.max(e.usual, 0.5) / growth;
      if (e.today >= 3 && e.prev > 0 && e.ratio >= prefs.sigLevel) spikes.push(e);
      if (key !== "topic" && e.old === 0 && e.two >= 2 && span > 3) fresh.push(e);
      if (key !== "topic" && e.two === 0 && e.old >= 6) quiet.push(e);
    }
  }
  spikes.sort((a, b) => b.ratio * Math.log2(b.today + 1) - a.ratio * Math.log2(a.today + 1));
  fresh.sort((a, b) => b.two - a.two); quiet.sort((a, b) => b.old - a.old);
  const seen = new Set(), big = [];
  for (const it of items.filter((x) => (now - Date.parse(x.date)) / H < 24 && mwOf(x) >= 100 && mwOf(x) <= 20000).sort((a, b) => mwOf(b) - mwOf(a))) { const k = it.facts?.project ?? it.title.slice(0, 30); if (!seen.has(k)) { seen.add(k); big.push(it); } }
  signals.at = stamp;
  return (signals.out = { spikes: spikes.slice(0, 10), fresh: fresh.slice(0, 8), quiet: quiet.slice(0, 8), big: big.slice(0, 6), base });
}
function renderSignals() {
  const s = signals(), n = s.spikes.length + s.fresh.length + s.quiet.length + s.big.length;
  $("#status").textContent = `What stands out today. Each country, company and topic is measured against its own last ${s.base} ${s.base === 1 ? "day" : "days"} in the feed.`;
  const go = (e, range) => { state.f = { [e.key]: [e.name] }; state.q = ""; state.tab = "latest"; state.range = range; state.limit = prefs.topN; render(); scrollTo({ top: 0 }); };
  const name = (e, range) => h("button", { class: "sg-name", title: `See the stories on ${e.name}`, onclick: () => go(e, range) }, e.key === "country" && isFav(e.name) ? "★ " : null, e.name);
  const shown = new Set();
  const story = (it) => (it && !shown.has(it.id) && shown.add(it.id) ? h("a", { class: "sg-story", href: safeUrl(it.url), onclick: (ev) => { if (ev.metaKey || ev.ctrlKey) return; ev.preventDefault(); openDetail(it); } }, titleOf(it.title)) : null);
  const usual = (e) => (e.usual >= 1 ? `usually ${Math.round(e.usual)} a day` : "usually under 1 a day");
  const block = (title, about, rows) => (rows.length ? h("section", { class: "sg-block" }, h("h3", {}, title), h("p", { class: "sg-about" }, about), h("div", { class: "sg-rows" }, rows)) : null);
  const max = Math.max(...s.spikes.map((e) => e.today), 1);
  $("#list").replaceChildren(h("li", { class: "signals" },
    !n ? h("div", { class: "empty" }, h("h3", {}, "Nothing out of the ordinary"), h("p", {}, "Coverage today is in line with the last few days. Signals appear here when a country, company or topic breaks its own pattern.")) : null,
    block("Unusually busy", "Far more coverage in the last 24 hours than is normal for them.", s.spikes.map((e) => h("div", { class: "sg-row" },
      h("div", { class: "sg-x" }, `×${e.ratio >= 10 ? Math.round(e.ratio) : e.ratio.toFixed(1)}`),
      h("div", { class: "sg-main" }, h("div", { class: "sg-head" }, name(e, 24), h("span", { class: "sg-kind" }, e.kind)),
        h("div", { class: "sg-bar", "aria-hidden": "true" }, h("i", { style: `width:${Math.max(4, (e.today / max) * 100)}%` }), h("b", { style: `left:${Math.min(100, (e.usual / max) * 100)}%` })),
        h("p", { class: "sg-num" }, h("b", {}, `${e.today} stories today`), ` · ${usual(e)}`), story(e.lead))))),
    block("New on the radar", "In the news in the last 48 hours after nothing at all earlier in the week.", s.fresh.map((e) => h("div", { class: "sg-row" },
      h("div", { class: "sg-x new" }, "New"),
      h("div", { class: "sg-main" }, h("div", { class: "sg-head" }, name(e, 48), h("span", { class: "sg-kind" }, e.kind)), h("p", { class: "sg-num" }, h("b", {}, `${e.two} stories`), " in 48 hours"), story(e.recent))))),
    block("Biggest numbers today", "The largest capacities named in today's headlines.", s.big.map((it) => h("div", { class: "sg-row" },
      h("div", { class: "sg-x cap" }, fmtCap(mwOf(it))),
      h("div", { class: "sg-main" }, h("div", { class: "sg-head" }, h("span", { class: "sg-where" }, placeOf(it)), h("span", { class: "sg-kind" }, it.segment)), story(it))))),
    block("Gone quiet", "Regularly in the news earlier in the week, silent for the last 48 hours.", s.quiet.map((e) => h("div", { class: "sg-row" },
      h("div", { class: "sg-x off" }, "0"),
      h("div", { class: "sg-main" }, h("div", { class: "sg-head" }, name(e, 168), h("span", { class: "sg-kind" }, e.kind)), h("p", { class: "sg-num" }, h("b", {}, `${e.old} stories`), ` earlier this week · last one ${e.last ? ago(e.last.date) : "days"} ago`)))))));
}

function renderAuctions() {
  const q = state.q.toLowerCase(), pickC = state.f.country ?? [], pickR = state.f.region ?? [];
  const all = (data.auctions ?? []).filter((a) =>
    (!aState.wind || /wind/i.test(a.tech)) &&
    (!q || `${a.title} ${a.countries.join(" ")} ${a.source}`.toLowerCase().includes(q)) &&
    (!pickC.length || a.countries.some((c) => pickC.includes(c))) && (!pickR.length || pickR.includes(a.region)));
  const rows = all.filter((a) => !aState.stage || a.stage === aState.stage);
  const count = (k) => all.filter((a) => a.stage === k).length;
  const gw = all.filter((a) => a.stage === "Result" && a.mw).reduce((n, a) => n + a.mw, 0), open = all.filter((a) => a.stage === "Open" && a.mw).reduce((n, a) => n + a.mw, 0);
  $("#status").textContent = `${all.length} auction and tender ${all.length === 1 ? "round" : "rounds"} on record, newest first. Read from the news: sizes and prices are as reported.`;
  const chip = (k, label, n) => h("button", { class: "chip", "aria-pressed": String(aState.stage === k), onclick: () => { aState.stage = aState.stage === k ? "" : k; renderAuctions(); } }, label, n !== undefined ? h("span", { class: "n" }, String(n)) : null);
  const byItem = new Map(data.items.map((it) => [it.id, it]));
  const place = (a) => a.countries.length ? a.countries.map((c) => h("button", { class: "a-country", onclick: () => openCountry(c) }, isFav(c) ? "★ " : "", c)) : h("span", { class: "muted" }, a.region && a.region !== "Global" ? a.region : "International");
  const row = (a) => { const it = byItem.get(a.id); return h("tr", { class: "st-" + a.stage.toLowerCase() },
    h("td", { class: "a-when" }, new Date(a.date).toLocaleDateString("en-GB", { day: "numeric", month: "short" })),
    h("td", { class: "a-place" }, place(a)),
    h("td", { class: "a-what" }, h("a", { href: safeUrl(a.url), target: "_blank", rel: "noopener", onclick: (e) => { if (it && !(e.metaKey || e.ctrlKey)) { e.preventDefault(); openDetail(it); } } }, a.title), h("span", { class: "a-src" }, `${a.source}${a.n ? ` +${a.n - 1}` : ""} · ${a.tech}`)),
    h("td", { class: "a-size" }, a.mw ? fmtCap(a.mw) : ""),
    h("td", { class: "a-price" }, a.price ?? ""),
    h("td", {}, h("span", { class: "a-stage" }, (A_STAGES.find(([k]) => k === a.stage) ?? [0, a.stage])[1]))); };
  $("#list").replaceChildren(h("li", { class: "auctions" },
    h("div", { class: "glance a-glance" }, h("div", { class: "figs" },
      ...[[String(count("Open")), "open now"], [String(count("Result")), "results"], [String(count("Halted")), "halted"], [String(new Set(all.flatMap((x) => x.countries)).size), "countries"]].map(([v, l]) => h("div", {}, h("strong", {}, v), h("span", {}, l))))),
    h("div", { class: "a-chips" }, chip("", "All", all.length), ...A_STAGES.filter(([k]) => count(k)).map(([k, label]) => chip(k, label, count(k))),
      h("button", { class: "chip a-wind", "aria-pressed": String(aState.wind), onclick: () => { aState.wind = !aState.wind; renderAuctions(); } }, "Wind only")),
    rows.length ? h("div", { class: "a-scroll" }, h("table", { class: "a-table" },
      h("thead", {}, h("tr", {}, ...["Date", "Country", "Round", "Size", "Price", "Stage"].map((t) => h("th", {}, t)))),
      h("tbody", {}, rows.map(row)))) : h("div", { class: "empty" }, h("h3", {}, "No rounds match"), h("p", {}, "Clear the filters or the search to see every round on record."))));
}

// The Data tab lives in its own file and is only fetched when it is opened.
async function renderData() {
  try {
    const m = await import("./stats.js");
    if (state.tab !== "data") return;
    await m.renderStats($("#dataDesk"), { store, toast, active: () => state.tab === "data", status: (t) => { if (state.tab === "data") $("#status").textContent = t; },
      news: (c) => { state.tab = "latest"; state.range = 168; state.q = ""; state.f = { country: [c] }; state.limit = prefs.topN; render(); scrollTo(0, 0); } });
  } catch { $("#status").textContent = "The figures could not be loaded. Check your connection and open the tab again."; }
}

async function openCountry(c) {
  lastFocus = document.activeElement;
  const el = $("#detail");
  el.classList.remove("settings");
  const all = data.items.filter((it) => (it.countries ?? []).includes(c) && allowed(it)).sort((a, b) => eff(b) - eff(a));
  const byDate = [...all].sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
  const projects = [...new Map(all.filter((it) => it.facts?.project).map((it) => [it.facts.project, it])).values()].sort((a, b) => mwOf(b) - mwOf(a));
  const firms = new Map(); for (const it of all) for (const f of it.companies ?? []) firms.set(f, (firms.get(f) ?? 0) + 1);
  const mw = projects.reduce((a, it) => a + mwOf(it), 0);
  const used = new Set();
  const sec = (title, cls, list, n = 5) => { const rows = list.filter((it) => !used.has(it.id)).slice(0, n); rows.forEach((it) => used.add(it.id)); return rows.length ? h("section", { class: "sec " + cls }, h("h3", {}, title),
    h("ul", { class: "c-list" }, rows.map((it) => h("li", {}, h("button", { onclick: () => openDetail(it) }, it.title), h("span", {}, `${srcName(it)} · ${ago(it.date)} ago`))))) : null; };
  const fig = (v, l) => h("div", {}, h("strong", {}, v), h("span", {}, l));
  const box = h("div", { class: "lmap" }), mapSec = h("section", { class: "sec sec-where" }, h("h3", {}, "Where it is happening"), box);
  put(el,
    h("div", { class: "detail-top" }, h("span", {}, "Country brief · last 7 days"), h("button", { class: "icon-btn", "aria-label": "Close", onclick: closeDetail }, svg(ICON.close))),
    h("h2", {}, c),
    h("div", { class: "glance c-figs" }, h("div", { class: "figs" }, fig(String(all.length), all.length === 1 ? "story" : "stories"), fig(String(projects.length), "projects on record"), mw ? fig(fmtCap(mw), "in those projects") : null, fig(String(firms.size), "companies"))),
    h("div", { class: "cta" },
      h("button", { class: "btn", onclick: () => setOnly("country", c) }, "Show only these stories"),
      h("button", { class: "btn line", "aria-pressed": String(isFav(c)), onclick: () => { toggleFav(c); openCountry(c); } }, isFav(c) ? "★ Favourite" : "☆ Add to favourites"),
      h("button", { class: "btn line", onclick: () => { setOnly("country", c); state.range = 168; render(); openOnePage(); } }, "One-page brief")),
    all.length ? null : h("p", { class: "note" }, "No stories about this country in the last 7 days."),
    sec("Policy and law", "sec-about", all.filter((it) => DESKS.policy.test(it))),
    sec("Ministries and regulators", "sec-src", all.filter((it) => DESKS.ministries.test(it)), 4),
    projects.length ? h("section", { class: "sec sec-sheet" }, h("h3", {}, "Projects in the news"),
      h("ul", { class: "c-list" }, projects.slice(0, 8).map((it) => h("li", {}, h("button", { onclick: () => openDetail(it) }, it.facts.project),
        h("span", {}, [capacity(it), it.facts.status, (it.facts.owners ?? []).slice(0, 2).map((o) => o.name).join(", ")].filter(Boolean).join(" · ")))))) : null,
    sec("Grids and electrification", "sec-where", all.filter((it) => DESKS.grids.test(it) || DESKS.electrification.test(it))),
    mapSec,
    sec("Other top stories", "sec-about", all, 6),
    sec("Most recent", "sec-src", byDate, 5),
    firms.size ? h("section", { class: "sec" }, h("h3", {}, "Companies active"), h("div", { class: "checks" }, [...firms].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([f, n]) => h("button", { class: "chip", onclick: () => { state.f.country = [c]; setOnly("company", f); } }, `${f} ${n}`)))) : null);
  el.hidden = false; $("#scrim").hidden = false; el.scrollTop = 0; el.focus();
  const L = await leaflet(), pts = [];
  detailMap?.remove();
  const map = detailMap = L.map(box, { scrollWheelZoom: true });
  tiles(L, map);
  for (const it of all.slice(0, 80)) { const loc = await locate(it); if (!loc || loc.level === "country") continue; const m = marker(L, loc, it); m.options.title = ""; m.bindTooltip(it.title, { direction: "top" }).on("click", () => openDetail(it)).addTo(map); pts.push([loc.lat, loc.lon]); }
  if (pts.length) map.fitBounds(pts, { padding: [40, 40], maxZoom: 7 });
  else { world ??= await fetch("world.json").then((r) => r.json()).catch(() => ({})); const w = world[c]; w ? map.setView([90 - (w.c[1] / 500) * 180, (w.c[0] / 1000) * 360 - 180], 4) : mapSec.remove(); }
}

// ---------- gallery ----------
const fmtCap = (v) => (v >= 1000 ? `${+(v / 1000).toFixed(2)} GW` : `${Math.round(v).toLocaleString("en-GB")} MW`);
const plate = (kicker, title, body, foot) => h("figure", { class: "plate" }, h("p", { class: "pk" }, kicker), h("figcaption", {}, title), body, foot ? h("p", { class: "pf" }, foot) : null);
const GLYPH = {
  turbine: "M12 13v8M9 21h6M12 13l-1-9 1-1 1 1-1 9zM12 13l7 5 .4 1.3-1.4.2-6-6.5zM12 13l-7 5-.4 1.3 1.4.2 6-6.5z",
  bolt: "M13 3 6 13h5l-1 8 8-11h-5l1-7z",
  home: "M4 11l8-7 8 7M6 10v9h12v-9M10 19v-5h4v5",
};
function chartCapacities(it) {
  const mine = mwOf(it);
  if (!mine) return null;
  // Only single projects: national targets and market totals would dwarf everything.
  const single = (x) => x.facts?.capacity_mw || (/wind/i.test(x.segment) && x.topic === "Projects & construction" && mwOf(x) <= 4000);
  const seen = new Set([it.facts?.project ?? it.title]);
  const others = data.items.filter((x) => x.id !== it.id && mwOf(x) > 0 && single(x)).sort((a, b) => mwOf(b) - mwOf(a))
    .filter((x) => { const k = x.facts?.project ?? x.title; if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 5);
  const rows = [{ n: it.facts?.project ?? "This story", v: mine, me: true }, ...others.map((x) => ({ n: x.facts?.project ?? x.title, v: mwOf(x) }))].sort((a, b) => b.v - a.v);
  if (rows.length < 3) return null;
  const max = rows[0].v;
  return plate("Scale", "How it compares with other wind projects in the news this week",
    h("div", { class: "bars" }, rows.map((r) => h("div", { class: "bar" + (r.me ? " me" : "") }, h("span", { class: "bn", title: r.n }, r.n), h("span", { class: "bt" }, h("i", { style: `width:${Math.max(1.5, (r.v / max) * 100)}%` })), h("span", { class: "bv" }, fmtCap(r.v))))),
    "Capacity as stated in each headline or project record. Source: WindBrief, Global Energy Monitor, Wikipedia.");
}
function chartOutput(it) {
  const mw = mwOf(it);
  if (!mw || !/wind/i.test(it.segment)) return null;
  const off = /offshore|floating/i.test(`${it.segment} ${it.facts?.technology ?? ""} ${it.title}`), cf = off ? 0.42 : 0.3;
  const twh = (mw * cf * 8760) / 1e6, homes = (twh * 1e6) / 3.5;
  const big = (v) => (v >= 1e6 ? `${(v / 1e6).toFixed(1)}m` : `${Math.round(v / 1000).toLocaleString("en-GB")}k`);
  const tile = (g, v, l) => h("div", { class: "tile" }, svg(GLYPH[g]), h("strong", {}, v), h("span", {}, l));
  return plate("In perspective", "What that capacity means",
    h("div", { class: "tiles" }, tile("turbine", fmtCap(mw), "installed capacity"), tile("bolt", `${twh >= 10 ? Math.round(twh) : twh.toFixed(1)} TWh`, "electricity a year"), tile("home", big(homes), "homes supplied")),
    `Estimate by WindBrief, not from the article: ${off ? "offshore" : "onshore"} wind at a ${Math.round(cf * 100)}% capacity factor; 3.5 MWh per home a year.`);
}
function chartStage(it) {
  const st = (it.facts?.status ?? "").toLowerCase();
  if (!st) return null;
  const steps = ["Announced", "Pre-construction", "Under construction", "Operational"];
  const at = /operat/.test(st) ? 3 : /under construction|construction began/.test(st) ? 2 : /pre-construction|proposed|consent/.test(st) ? 1 : /announced|early|discovered/.test(st) ? 0 : -1;
  if (at < 0) return null;
  return plate("Stage", `Where ${it.facts.project} stands`,
    h("ol", { class: "stages" }, steps.map((x, i) => h("li", { class: i < at ? "done" : i === at ? "now" : "" }, h("i", {}), h("span", {}, x)))),
    `Status in the project record${it.facts.commissioning ? `; start year on record: ${it.facts.commissioning}` : ""}. It may lag behind the news.`);
}
function chartOwners(it) {
  const o = it.facts?.owners ?? [];
  if (o.length < 2) return null;
  const staked = o.every((x) => parseFloat(x.stake));
  const tones = ["var(--accent)", "oklch(0.62 0.07 250)", "oklch(0.7 0.06 160)", "oklch(0.72 0.08 80)", "oklch(0.6 0.03 240)", "oklch(0.75 0.02 240)"];
  return plate("Ownership", "Who is behind the project",
    h("div", { class: "owners" },
      staked ? h("div", { class: "split" }, o.map((x, i) => h("i", { style: `flex:${parseFloat(x.stake)};background:${tones[i % tones.length]}`, title: `${x.name} ${x.stake}` }))) : null,
      h("ul", {}, o.map((x, i) => h("li", {}, h("i", { style: `background:${tones[i % tones.length]}` }), h("span", {}, x.name), h("b", {}, x.stake ?? ""))))),
    staked ? "Stakes as listed in the project record." : "Stakes are not listed in the project record.");
}
function openGallery(it) {
  const pics = [];
  const add = (src, credit, link) => { if (src && !pics.some((p) => p.src === src)) pics.push({ src, credit, link }); };
  add(it.img, srcName(it), it.url);
  for (const x of it.sources ?? []) if (x.i) add(x.i, x.n, x.u);
  for (const x of it.facts?.images ?? []) add(x.src, x.credit, x.link);
  const dlg = h("dialog", { class: "gallery", "aria-label": "Gallery" });
  const charts = [chartOutput(it), chartCapacities(it), chartStage(it), chartOwners(it)].filter(Boolean);
  put(dlg,
    h("div", { class: "g-top" }, h("h2", {}, "Gallery"), h("button", { class: "icon-btn", "aria-label": "Close gallery", onclick: () => dlg.close() }, svg(ICON.close))),
    h("p", { class: "note" }, it.title),
    charts.length ? h("h3", { class: "g-h" }, "Infographics") : null,
    charts.length ? h("div", { class: "g-charts" }, charts) : null,
    pics.length ? h("h3", { class: "g-h" }, "Photographs") : null,
    pics.length ? h("div", { class: "g-grid" }, pics.map((p) => { const im = h("img", { src: p.src, alt: "", loading: "lazy", referrerpolicy: "no-referrer" }); const fig = h("figure", {}, h("a", { href: safeUrl(p.link), target: "_blank", rel: "noopener" }, im), h("figcaption", {}, "Photo: ", h("a", { href: safeUrl(p.link), target: "_blank", rel: "noopener" }, p.credit))); im.onerror = () => fig.remove(); return fig; }))
      : h("p", { class: "note" }, "No pictures found for this story yet. They are collected from the outlets that cover it and from Wikimedia Commons, and more arrive every half hour."));
  dlg.addEventListener("close", () => dlg.remove());
  dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });
  document.body.append(dlg);
  dlg.showModal();
}

// ---------- one-page brief ----------
function openOnePage() {
  const list = visible();
  if (!list.length) return toast("No stories on screen to write about.");
  const picked = (k) => [...(state.f[k] ?? [])];
  const scope = [...picked("country"), ...picked("region"), ...picked("segment"), state.q ? `“${state.q}”` : ""].filter(Boolean).join(" · ") || "Global wind and power markets";
  const top = [...list].sort((a, b) => eff(b) - eff(a)).slice(0, 6);
  const day = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  const tally = (get) => { const m = new Map(); for (const it of list) for (const v of get(it)) if (v && v !== "Other" && v !== "Global") m.set(v, (m.get(v) ?? 0) + 1); return [...m].sort((a, b) => b[1] - a[1]); };
  const topics = tally((it) => [it.topic]).slice(0, 4), places = tally((it) => it.countries ?? []).slice(0, 5), firms = tally((it) => it.companies ?? []).slice(0, 5);
  const mw = list.reduce((a, it) => a + mwOf(it), 0);
  const pol = list.filter((it) => DESKS.policy.test(it)).sort((a, b) => eff(b) - eff(a)).slice(0, 2);
  const ctx = [
    `${list.length} stories in the last ${state.range >= 168 ? "7 days" : state.range + " hours"}${topics.length ? `, mostly on ${topics.map(([n, c]) => `${n.toLowerCase()} (${c})`).join(", ")}` : ""}.`,
    places.length > 1 ? `Most active markets: ${places.map(([n, c]) => `${n} (${c})`).join(", ")}.` : "",
    firms.length ? `Companies most in the news: ${firms.map(([n]) => n).join(", ")}.` : "",
    mw ? `Capacity named across these stories adds up to about ${mw >= 1000 ? (mw / 1000).toFixed(1) + " GW" : Math.round(mw) + " MW"} (headline figures, may overlap).` : "",
    pol.length ? `On the policy side: ${pol.map((it) => it.title).join("; ")}.` : "",
  ].filter(Boolean);
  const bullet = (it) => `${it.title}.${it.brief ? " " + it.brief.split(/(?<=[.!?])\s/)[0] : ""}${factText(it)}`;
  const dlg = h("dialog", { class: "gallery onepage", "aria-label": "One-page brief" });
  const sheet = h("article", { class: "sheet" },
    h("p", { class: "kicker" }, `WindBrief · ${day}`),
    h("h1", { contenteditable: "true" }, scope),
    h("h3", {}, "Key developments"),
    h("ul", { class: "points", contenteditable: "true" }, top.map((it) => h("li", {}, bullet(it), " ", h("span", { class: "ref" }, `(${srcName(it)}, ${dayOf(it)})`)))),
    h("h3", {}, "Context"),
    h("div", { contenteditable: "true" }, ctx.map((x) => h("p", {}, x))),
    h("h3", {}, "Our data"),
    h("div", { class: "slot", contenteditable: "true" }, "Paste your chart here."),
    h("h3", {}, "Sources"),
    h("ol", { class: "srcs" }, top.map((it) => h("li", {}, `${srcName(it)}: `, h("a", { href: safeUrl(it.url) }, it.url.replace(/^https?:\/\/(www\.)?/, "").slice(0, 70))))));
  put(dlg,
    h("div", { class: "g-top noprint" }, h("h2", {}, "One-page brief"), h("button", { class: "icon-btn", "aria-label": "Close", onclick: () => dlg.close() }, svg(ICON.close))),
    h("p", { class: "note noprint" }, "Built from the stories on screen: filter by country or region first. Every text here can be edited, and a chart can be pasted into the box."),
    h("div", { class: "cta noprint" },
      h("button", { class: "btn", onclick: () => window.print() }, "Print or save as PDF"),
      h("button", { class: "btn line", onclick: async () => { try { await navigator.clipboard.write([new ClipboardItem({ "text/html": new Blob([sheet.outerHTML], { type: "text/html" }), "text/plain": new Blob([sheet.innerText], { type: "text/plain" }) })]); toast("Copied. Paste it into Word, PowerPoint or an email."); } catch { toast("Couldn't copy. Your browser blocked the clipboard."); } } }, "Copy to paste in a document")),
    sheet);
  dlg.addEventListener("close", () => { document.documentElement.classList.remove("printing"); dlg.remove(); });
  document.body.append(dlg);
  document.documentElement.classList.add("printing");
  dlg.showModal();
}

// ---------- change requests ----------
let rec = null;
function openChanges() {
  lastFocus = document.activeElement;
  const el = $("#detail");
  el.classList.add("settings");
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const area = h("textarea", { class: "draft", rows: 10, placeholder: "Say or type what you would change: a section to add, something that is wrong, a source you miss…", "aria-label": "Your change request" });
  area.value = store.get("change", "");
  area.addEventListener("input", () => store.set("change", area.value));
  const lang = h("select", { "aria-label": "Language you will speak" }, [["es-ES", "Español"], ["en-GB", "English"], ["fr-FR", "Français"], ["pt-PT", "Português"]].map(([v, n]) => h("option", { value: v }, n)));
  const state2 = h("span", { class: "rec-state" }, "");
  const mic = h("button", { class: "btn", type: "button" }, "Start dictating");
  const stop = () => { try { rec?.stop(); } catch {} rec = null; mic.textContent = "Start dictating"; mic.classList.remove("live"); state2.textContent = ""; };
  mic.onclick = () => {
    if (rec) return stop();
    if (!SR) return toast("This browser cannot transcribe. Use the microphone key on your keyboard instead.");
    const base = area.value ? area.value.replace(/\s*$/, " ") : "";
    let done = "";
    rec = new SR(); rec.lang = lang.value; rec.continuous = true; rec.interimResults = true;
    rec.onresult = (e) => { let live = ""; for (let i = e.resultIndex; i < e.results.length; i++) { const t = e.results[i][0].transcript; if (e.results[i].isFinal) done += t.trim() + ". "; else live += t; } area.value = base + done + live; store.set("change", area.value); };
    rec.onerror = (e) => { toast(e.error === "not-allowed" ? "Allow the microphone for this page to dictate." : "Dictation stopped. Press Start to go on."); stop(); };
    rec.onend = () => { if (rec) stop(); };
    rec.start(); mic.textContent = "Stop"; mic.classList.add("live"); state2.textContent = "Listening…";
  };
  const text = () => `WindBrief · change request (${new Date().toLocaleDateString("en-GB")})\n\n${area.value.trim()}`;
  put(el,
    h("div", { class: "detail-top" }, h("span", {}, "Kept on this device until you send it"), h("button", { class: "icon-btn", "aria-label": "Close", onclick: () => { stop(); closeDetail(); } }, svg(ICON.close))),
    h("h2", {}, "Changes"),
    h("p", { class: "note" }, "Say what you would like changed in WindBrief. It is written down as you speak; check it, then send it by WhatsApp to the person who looks after the page."),
    h("div", { class: "draft-opts" }, mic, lang, state2),
    area,
    h("div", { class: "cta" },
      h("button", { class: "btn", onclick: () => { if (!area.value.trim()) return toast("Nothing to send yet."); stop(); sendText("wa", "WindBrief change request", text()); } }, "Send by WhatsApp"),
      h("button", { class: "btn line", onclick: () => sendText("copy", "", text()) }, "Copy"),
      h("button", { class: "btn ghost", onclick: () => { area.value = ""; store.set("change", ""); } }, "Clear")),
    h("p", { class: "note" }, SR ? "Dictation uses your browser's speech service. Nothing is sent to anyone until you press Send." : "This browser cannot transcribe speech: type the text, or use the microphone key on your phone keyboard."));
  el.hidden = false; $("#scrim").hidden = false; el.scrollTop = 0; el.focus();
}

// ---------- export ----------
const dayOf = (it) => new Date(it.date).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
async function copyBullets(items) {
  if (!items.length) return toast("Nothing to copy.");
  const esc = (x) => String(x).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const factLine = (it) => { const f = it.facts; if (!f) return ""; const own = (f.owners ?? []).map((o) => o.name + (o.stake ? ` ${o.stake}` : "")).join(", "); const bits = [f.capacity_mw ? `${f.capacity_mw.toLocaleString("en-GB")} MW` : "", f.status, [f.location, f.country].filter(Boolean).join(", "), own && `owners: ${own}`, f.operator && `operator: ${f.operator}`, f.commissioning && `start: ${f.commissioning}`].filter(Boolean); return bits.length ? ` Project (${f.project}): ${bits.join("; ")}.` : ""; };
  const line = (it) => `${it.title}.${it.brief ? " " + it.brief : ""}${factLine(it)} (${srcName(it)}, ${dayOf(it)})`;
  const text = items.map((it) => `• ${line(it)}\n  ${linkOf(it)}`).join("\n");
  const html = "<ul>" + items.map((it) => `<li><b>${esc(it.title)}.</b>${it.brief ? " " + esc(it.brief) : ""}${esc(factLine(it))} (<a href="${esc(linkOf(it))}">${esc(srcName(it))}</a>, ${dayOf(it)})</li>`).join("") + "</ul>";
  try {
    if (window.ClipboardItem) await navigator.clipboard.write([new ClipboardItem({ "text/html": new Blob([html], { type: "text/html" }), "text/plain": new Blob([text], { type: "text/plain" }) })]);
    else await navigator.clipboard.writeText(text);
    toast(items.length === 1 ? "Bullet copied." : `${items.length} bullets copied.`);
  } catch { toast("Couldn't copy. Your browser blocked the clipboard."); }
}
function downloadCsv(items) {
  if (!items.length) return toast("Nothing to download.");
  const cols = ["Date", "Headline", "Summary", "Source", "Link", "Market", "Topic", "Region", "Countries", "Companies", "Capacity (MW)", "Project", "Status", "Owners", "Operator", "Location", "Latitude", "Longitude", "Other outlets"];
  const q = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const rows = items.map((it) => { const f = it.facts ?? {}; return [it.date.slice(0, 16).replace("T", " "), it.title, it.brief, srcName(it), it.url, it.segment, it.topic, it.region, (it.countries ?? []).join("; "), (it.companies ?? []).join("; "), mwOf(it) || "", f.project, f.status, (f.owners ?? []).map((o) => o.name + (o.stake ? ` (${o.stake})` : "")).join("; "), f.operator, f.location ?? it.geo?.label, f.lat ?? it.geo?.lat, f.lon ?? it.geo?.lon, (it.sources ?? []).map((x) => x.n).join("; ")].map(q).join(","); });
  const blob = new Blob(["\ufeff" + cols.map(q).join(",") + "\r\n" + rows.join("\r\n")], { type: "text/csv;charset=utf-8" });
  const a = h("a", { href: URL.createObjectURL(blob), download: `windbrief-${new Date().toISOString().slice(0, 10)}.csv` });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  toast(`${items.length} stories downloaded.`);
}

// ---------- toast ----------
let toastTimer;
function toast(msg, fresh) {
  const t = $("#toast"); t.classList.toggle("fresh", !!fresh); t.hidden = false; clearTimeout(toastTimer);
  if (fresh) t.replaceChildren(h("i", { "aria-hidden": "true" }), msg, h("button", { onclick: () => { state.onlyNew = true; t.hidden = true; render(); scrollTo({ top: 0, behavior: "smooth" }); } }, "Show"));
  else t.textContent = msg;
  toastTimer = setTimeout(() => (t.hidden = true), fresh ? 9000 : 2600);
}

// ---------- settings ----------
function openSettings() {
  lastFocus = document.activeElement;
  const el = $("#detail");
  el.classList.add("settings");
  const save = (k, v) => { prefs[k] = v; store.set("prefs", cleanPrefs()); applyPrefs(); state.limit = prefs.topN; render(); };
  const sel = (k, label, opts, hint) => h("div", { class: "set" }, h("label", { for: "p-" + k }, label, hint ? h("small", {}, hint) : null),
    h("select", { id: "p-" + k, onchange: (e) => save(k, typeof PREF_DEFAULTS[k] === "number" ? +e.target.value : e.target.value) }, opts.map(([v, t]) => h("option", { value: v, selected: String(prefs[k]) === String(v) }, t))));
  const sw = (k, label, hint) => { const b = h("button", { class: "switch", role: "switch", "aria-checked": String(!!prefs[k]), "aria-label": label, onclick: () => { save(k, !prefs[k]); b.setAttribute("aria-checked", String(prefs[k])); } }); return h("div", { class: "set" }, h("div", { class: "lab" }, label, hint ? h("small", {}, hint) : null), b); };
  const txt = (k, label, hint, ph, area) => h("div", { class: "set wide" }, h("label", { for: "p-" + k }, label, hint ? h("small", {}, hint) : null),
    area ? h("textarea", { id: "p-" + k, placeholder: ph, onchange: (e) => save(k, e.target.value) }, prefs[k]) : h("input", { id: "p-" + k, type: "text", value: prefs[k], placeholder: ph, onchange: (e) => save(k, e.target.value) }));
  const gid = (t) => "sg-" + t.toLowerCase().replace(/[^a-z]+/g, "-");
  const groups = [];
  const group = (title, hint, ...rows) => { groups.push(title); return h("section", { class: "set-group", id: gid(title) }, h("h3", {}, title), hint ? h("p", {}, hint) : null, rows); };
  const markets = FACETS[0].order, topics = FACETS[1].order.filter((t) => t !== "Other");
  // More / less of a subject: one tap raises it, a second lowers it, a third puts it back.
  const weigh = (label, names) => h("div", { class: "set wide" }, h("div", { class: "lab" }, label, h("small", {}, "Tap once for more, twice for less, three times to reset.")), h("div", { class: "checks" }, names.map((n) => { const b = h("button", { class: "chip weigh", onclick: () => { const w = { ...prefs.weights }, cur = w[n] ?? 0; cur === 0 ? (w[n] = 1) : cur === 1 ? (w[n] = -1) : delete w[n]; save("weights", w); paint(); } }); const paint = () => { const v = prefs.weights[n] ?? 0; b.dataset.w = v; b.replaceChildren(v > 0 ? "↑ " : v < 0 ? "↓ " : "", n); b.title = v > 0 ? "Ranked higher" : v < 0 ? "Ranked lower" : "Normal"; }; paint(); return b; })));
  const PROFILES = [
    ["Offshore developer", { "Offshore wind": 1, "Floating wind": 1, "Auctions & tenders": 1, "Projects & construction": 1, "Legal & permitting": 1, Solar: -1, Hydrogen: -1 }],
    ["Policy & auctions desk", { "Policy & regulation": 1, "Auctions & tenders": 1, "Legal & permitting": 1, "Corporate & earnings": -1, "Technology & turbines": -1 }],
    ["Turbines & supply chain", { "Technology & turbines": 1, "Supply chain & manufacturing": 1, "Onshore wind": 1, "Offshore wind": 1, "Policy & regulation": -1 }],
    ["Deals & finance", { "Finance & deals": 1, "Corporate & earnings": 1, "Auctions & tenders": 1, "Environment & community": -1, "Research & data": -1 }],
    ["Balanced", {}],
  ];
  const sameW = (a) => JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(prefs.weights).sort());
  const ACCENTS = [["teal", "Teal"], ["blue", "Blue"], ["green", "Green"], ["violet", "Violet"], ["amber", "Amber"], ["rose", "Rose"]];
  const swatches = h("div", { class: "set" }, h("div", { class: "lab" }, "Accent colour"), h("div", { class: "swatches" }, ACCENTS.map(([k, t]) => h("button", { class: "swatch", "data-c": k, title: t, "aria-label": t, "aria-pressed": String(prefs.accent === k), onclick: (e) => { const me = e.currentTarget; save("accent", k); for (const x of swatches.querySelectorAll(".swatch")) x.setAttribute("aria-pressed", String(x === me)); } }))));
  put(el,
    h("div", { class: "detail-top" }, h("span", {}, "Saved on this device"), h("button", { class: "icon-btn", "aria-label": "Close settings", onclick: closeDetail }, svg(ICON.close))),
    h("h2", {}, "Settings"),
    h("nav", { class: "set-nav", "aria-label": "Settings sections" }),
    group("Your profile", "One tap sets what ranks higher and lower. Fine-tune it below; nothing is hidden.",
      h("div", { class: "set wide" }, h("div", { class: "checks profiles" }, PROFILES.map(([t, w]) => h("button", { class: "chip", "aria-pressed": String(sameW(w)), onclick: () => { save("weights", { ...w }); const top = el.scrollTop; openSettings(); el.scrollTop = top; toast(`Profile set: ${t}.`); } }, t)))),
      weigh("Topics", topics), weigh("Markets", markets),
      sel("fresh", "When ranking, prefer", [[0.08, "The biggest stories, even a day old"], [0.25, "A balance of both"], [0.6, "The newest stories"]]),
      sel("favBoost", "Favourites", [[0, "Mark them, do not move them"], [18, "Rank them higher"], [45, "Always near the top"]], "Your starred countries and companies.")),
    group("Appearance", null,
      swatches,
      sel("heads", "Headlines", [["serif", "Newspaper serif"], ["sans", "Clean sans"]]),
      sel("theme", "Theme", [["system", "Match my device"], ["light", "Light"], ["dark", "Dark"]]),
      sel("size", "Text size", [["compact", "Small"], ["normal", "Standard"], ["large", "Large"]]),
      sel("rows", "Stories in the lists", [["closed", "Closed: headline only, more per screen"], ["open", "Open: summary, picture and links"]]),
      sel("density", "Spacing", [["comfortable", "Comfortable"], ["compact", "Compact, more stories per screen"]]),
      sw("briefs", "Show summaries", "The one-line brief under each headline.")),
    group("What is on screen", "Switch off what you do not use. Top stories always stays.",
      h("div", { class: "set wide" }, h("div", { class: "lab" }, "Tabs to show"), h("div", { class: "checks" }, TAB_NAMES.filter(([k]) => k !== "brief" && k !== "map").map(([k, t]) => { const b = h("button", { class: "chip", "aria-pressed": String(!prefs.hideTabs.includes(k)), onclick: () => { const on = prefs.hideTabs.includes(k); save("hideTabs", on ? prefs.hideTabs.filter((x) => x !== k) : [...prefs.hideTabs, k]); b.setAttribute("aria-pressed", String(on)); if (!on && state.tab === k) { state.tab = "brief"; render(); } } }, t); return b; }))),
      sw("glance", "Figures at the top", "Stories, countries and megawatts for what is on screen."),
      sw("where", "Country above each headline"),
      sw("thumbs", "Pictures in the list"),
      sw("rowLinks", "Open original and Translate under each story", "They are always inside the story sheet.")),
    group("Your briefing", "What you see when you open WindBrief.",
      sel("startWith", "Open with", [["last", "Where I left off"], ["clean", "Everything, no filters"], ...views.map((v) => [v.name, `My view: ${v.name}`])]),
      sel("startTab", "First list", TAB_NAMES.filter(([k]) => k !== "saved"), "Used when not opening where you left off."),
      sel("startRange", "Time range", [[24, "Last 24 hours"], [48, "Last 48 hours"], [168, "Last 7 days"]]),
      sel("topN", "Stories in the top list", [[10, "10"], [20, "20"], [30, "30"], [50, "50"]]),
      sel("refreshMin", "Check for new stories", [[5, "Every 5 minutes"], [10, "Every 10 minutes"], [30, "Every 30 minutes"], [0, "Only when I press Refresh"]])),
    group("Alerts & signals", "How WindBrief tells you something has happened.",
      sw("notify", "Green notice when stories arrive"),
      sel("notifyOnly", "Notify me about", [["all", "Every new story"], ["fav", "Only my favourites"]]),
      sw("tabBadge", "Count new stories in the browser tab", "Shown while WindBrief is open in the background."),
      sel("sigLevel", "Signals sensitivity", [[1.5, "Show more: 1.5 times the usual"], [2, "Standard: twice the usual"], [3, "Only strong ones: three times"]], "How far above normal a name must be to appear in Signals."),
      sw("sigTeaser", "Unusual today, on the front page", "One line in the figures at the top.")),
    group("Favourites", "Stories about these rank higher and carry a mark. You can also add a country from its brief: click the country above any headline.",
      txt("watchCountries", "Countries", "Separate with commas.", "United Kingdom, Taiwan, Poland"),
      txt("watchCompanies", "Companies and projects", "Also matched against headlines.", "Ørsted, Vestas, Hornsea"),
      txt("hiWords", "Words to highlight", "Marked in every headline, without changing the order.", "floating, CfD, repowering")),
    group("Leave out", "Hidden everywhere except Saved.",
      h("div", { class: "set wide" }, h("div", { class: "lab" }, "Markets to hide"), h("div", { class: "checks" }, markets.map((m) => { const b = h("button", { class: "chip", "aria-pressed": String(prefs.hideMarkets.includes(m)), onclick: () => { const cur = new Set(prefs.hideMarkets); cur.has(m) ? cur.delete(m) : cur.add(m); save("hideMarkets", [...cur]); b.setAttribute("aria-pressed", String(cur.has(m))); } }, m); return b; }))),
      txt("mutedSources", "Sources to mute", "Exact outlet names, separated by commas.", "Example Daily, Another Outlet"),
      txt("mutedWords", "Words to mute", "Headlines containing any of these are hidden.", "sponsored, webinar"),
      sel("minScore", "Minimum importance", [[0, "Show everything"], [40, "Skip minor items"], [55, "Solid industry news and above"], [70, "Major stories only"]]),
      sel("trLang", "Translate articles to", TR_LANGS, "Used by every Translate button."),
      sw("hideRead", "Hide stories I've opened")),
    group("Reading", null,
      sw("newTab", "Open articles in a new tab")),
    group("Your data", "Views, saved stories and settings live in this browser only.",
      h("div", { class: "set-actions" },
        h("button", { class: "btn line", onclick: () => { const clean = cleanPrefs(); const blob = new Blob([JSON.stringify({ prefs: clean, views, saved }, null, 2)], { type: "application/json" }); const a = h("a", { href: URL.createObjectURL(blob), download: "windbrief-backup.json" }); a.click(); URL.revokeObjectURL(a.href); } }, "Download backup"),
        h("button", { class: "btn line", onclick: () => { const inp = h("input", { type: "file", accept: "application/json", onchange: async () => { try { const b = JSON.parse(await inp.files[0].text()); if (b.prefs) { prefs = { ...PREF_DEFAULTS, ...b.prefs }; store.set("prefs", b.prefs); } if (Array.isArray(b.views)) { views = b.views; store.set("views", views); } if (b.saved) { saved = b.saved; store.set("saved", saved); } applyPrefs(); render(); openSettings(); toast("Backup restored."); } catch { toast("That file isn't a WindBrief backup."); } } }); inp.click(); } }, "Restore backup"),
        h("button", { class: "btn line", onclick: () => { read = new Set(); store.set("read", []); render(); toast("Reading history cleared."); } }, "Clear reading history"),
        h("button", { class: "btn line", onclick: () => { if (!confirm("Reset all settings to their defaults? Saved stories and views are kept.")) return; prefs = { ...PREF_DEFAULTS }; store.set("prefs", {}); applyPrefs(); render(); openSettings(); } }, "Reset settings"))));
  put($(".set-nav", el), groups.map((t) => h("button", { class: "chip", onclick: () => $("#" + gid(t), el).scrollIntoView({ behavior: "smooth", block: "start" }) }, t)));
  el.hidden = false; $("#scrim").hidden = false; el.scrollTop = 0; el.focus();
}

// Menus close after a choice, on a click outside and with Escape.
document.addEventListener("click", (e) => { for (const m of document.querySelectorAll("details.menu[open]")) if (!m.contains(e.target) || e.target.closest(".menu-items button")) m.open = false; });
document.addEventListener("keydown", (e) => { if (e.key === "Escape") for (const m of document.querySelectorAll("details.menu[open]")) m.open = false; });
