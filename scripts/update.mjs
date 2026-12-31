// WindBrief updater: fetch -> filter -> cluster -> classify -> publish.
// Runs on a schedule (GitHub Actions). Safe to run by hand: `node scripts/update.mjs`.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";
import { XMLParser } from "fast-xml-parser";
import { SEARCHES, FEEDS, FOREIGN, TIER1, BLOCKED, GLOBAL } from "./sources.mjs";
import { translateTitles, translateText } from "./translate.mjs";
import { SEGMENTS, TOPICS, REGIONS, COUNTRIES, COUNTRY_MATCHERS, COMPANY_MATCHERS, regionOf } from "./taxonomy.mjs";
import { classifyWithAI, groupWithAI } from "./ai.mjs";
import { embedTitles, cosine } from "./embed.mjs";
import { updateLedger } from "./auctions.mjs";
import { addFactSheets } from "./facts.mjs";
const TLD_COUNTRY = { uk: "United Kingdom", ie: "Ireland", de: "Germany", fr: "France", es: "Spain", it: "Italy", nl: "Netherlands", be: "Belgium", dk: "Denmark", se: "Sweden", no: "Norway", fi: "Finland", pl: "Poland", pt: "Portugal", gr: "Greece", tr: "Turkey", au: "Australia", nz: "New Zealand", in: "India", jp: "Japan", kr: "South Korea", cn: "China", tw: "Taiwan", vn: "Vietnam", ph: "Philippines", br: "Brazil", mx: "Mexico", ar: "Argentina", cl: "Chile", za: "South Africa", ca: "Canada", eus: "Spain", cat: "Spain", gal: "Spain", co: "Colombia", pe: "Peru", uy: "Uruguay", ng: "Nigeria", gh: "Ghana", ke: "Kenya", eg: "Egypt", ma: "Morocco", hk: "China", my: "Malaysia", sg: "Singapore", id: "Indonesia", th: "Thailand", pk: "Pakistan", bd: "Bangladesh", lk: "Sri Lanka", ae: "United Arab Emirates", sa: "Saudi Arabia", il: "Israel", ch: "Switzerland", at: "Austria", cz: "Czech Republic", hu: "Hungary", ro: "Romania", bg: "Bulgaria", hr: "Croatia", rs: "Serbia", ua: "Ukraine", ee: "Estonia", lv: "Latvia", lt: "Lithuania", sk: "Slovakia", ru: "Russia" };
const LANG_COUNTRY = { ja: "Japan", ko: "South Korea", vi: "Vietnam", pl: "Poland", tr: "Turkey", da: "Denmark", sv: "Sweden", no: "Norway", it: "Italy", nl: "Netherlands", de: "Germany", fr: "France", "zh-CN": "China", "zh-TW": "Taiwan", fi: "Finland", el: "Greece", ro: "Romania", cs: "Czech Republic", hu: "Hungary", uk: "Ukraine", id: "Indonesia", th: "Thailand", hi: "India" };
import { lookupProjects } from "./lookup.mjs";
import { enrich } from "./enrich.mjs";

const ROOT = new URL("..", import.meta.url);
const STORE = new URL("docs/data/store.json", ROOT);
const OUT = new URL("docs/data/news.json", ROOT);
const KEEP_DAYS = 7;
const DAY = 864e5;
const now = Date.now();

// ---------- fetch ----------
const xml = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "@_", textNodeName: "#text", trimValues: true, processEntities: true, htmlEntities: true });
const UA = "Mozilla/5.0 (compatible; WindBriefBot/1.0; news reader)";

async function fetchText(url, tries = 3) {
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, { headers: { "user-agent": UA, accept: "application/rss+xml, application/atom+xml, application/xml, text/xml, */*" }, signal: AbortSignal.timeout(25000), redirect: "follow" });
      if (res.ok) return await res.text();
      if (res.status < 500 && res.status !== 429) throw new Error(`HTTP ${res.status}`);
    } catch (e) {
      if (i === tries - 1) throw e;
    }
    await new Promise((r) => setTimeout(r, 1500 * (i + 1)));
  }
  throw new Error("no response");
}

const text = (v) => (v == null ? "" : typeof v === "object" ? String(v["#text"] ?? "") : String(v));
const arr = (v) => (v == null ? [] : Array.isArray(v) ? v : [v]);
const stripHtml = (s) => text(s).replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&#8217;|&rsquo;/g, "’").replace(/&#\d+;|&\w+;/g, " ").replace(/\s+/g, " ").trim();
const clip = (s, n) => (s.length <= n ? s : s.slice(0, n).replace(/\s+\S*$/, "") + "…");

function parseFeed(body, src) {
  const doc = xml.parse(body);
  const items = doc?.rss?.channel?.item ?? doc?.feed?.entry ?? doc?.["rdf:RDF"]?.item ?? [];
  return arr(items).map((it) => {
    let link = it.link;
    if (Array.isArray(link)) link = link.find((l) => l?.["@_rel"] !== "self" && l?.["@_href"]) ?? link[0];
    const url = typeof link === "object" ? link?.["@_href"] ?? text(link) : text(link);
    let title = stripHtml(it.title);
    let source = src.name;
    let snippet = "";
    if (src.kind === "search") {
      source = text(it.source) || "Google News";
      if (/^https?:\/\//.test(source)) source = source.replace(/^https?:\/\/(www\.)?/, "").replace(/\/.*$/, "");
      const suffix = ` - ${source}`;
      if (title.endsWith(suffix)) title = title.slice(0, -suffix.length).trim();
    } else {
      snippet = clip(stripHtml(it.description ?? it.summary ?? it["content:encoded"] ?? it.content ?? ""), 320);
    }
    const date = Date.parse(text(it.pubDate ?? it.published ?? it.updated ?? it["dc:date"]));
    return { title, url: url.trim(), source, snippet, date, ...(src.lang ? { lang: src.lang } : {}), focus: src.focus ?? (src.name.startsWith("site:") ? "wind" : "search") };
  });
}

// ---------- relevance ----------
const ENERGY = /\b(offshore wind|onshore wind|floating wind|wind\s?(farm|power|energy|turbine|project|park|industry|sector|developer|auction|tender|capacity|generation|lease|fleet|blade|installation|market)s?|windfarms?|turbines?|nacelles?|monopiles?|wind[- ]solar|renewables?|clean energy|green energy|energy transition|net[- ]zero|solar|photovoltaic|battery storage|energy storage|green hydrogen|electrolys\w+|interconnector|transmission line|power grid|electricity grid|grid (operator|expansion|investment|congestion|code|upgrade)s?|transmission system operator|curtailment|electrif\w+|heat pumps?|electricity demand|EV charging|energy minist\w+|minist\w+ (of|for) energy|energy secretary|energy department|department of energy|energy regulator|energy commissioner|energy (law|act|bill)|electricity act|grid connection|electricity market|power purchase agreement|PPA|CfD|contracts? for difference|decarboni[sz]\w+|\d+(\.\d+)?\s?[GM]W)\b/i;
const WINDY = /\b(wind|turbines?|windfarms?|nacelle|monopile|blade)\b/i;
const WEATHER = /\b(wind (advisory|warning|chill|gusts?|speeds?|damage|storm)|high winds?|strong winds?|gusty|tornado|hurricane|typhoon|cyclone|wildfire|blizzard|forecast: |second wind|wind down|winds down|wind up|winds up)\b/i;
const JUNK = /\b(stocks?:|stocks? (rally|rallies|surge|soar|jump|to (buy|watch))|stock (price|falls|rises|jumps|slides)|shares? (gain|rall(y|ies)|rise|fall|jump|slide|surge|drop|climb|soar)s?|share price|shares (up|down)|stock (climbs|surges|soars|drops|gains)|\((NYSE|NASDAQ|NSE|BSE|LSE|ASX): ?[A-Z.]+\)|\bETFs?\b|should you buy|buy or sell|price target|buy rating|market (size|report|outlook) (to|20\d\d)|CAGR|research report|horoscope|crossword|wordle)\b/i;

const CORE = /wind|turbine|solar|photovolt|renewabl|energy|power|electri|grid|transmission|hydrogen|batter|storage|offshore|nuclear|auction|tender|tariff|utilit|megawatt|gigawatt|\b[MG]Wh?\b|\bPPA\b|decarbon|climate|emission|net.zero|carbon|coal|\bLNG\b|pipeline|interconnect|substation|heat pump|\bEVs?\b/i;
function relevant(a) {
  const t = `${a.title} ${a.snippet}`;
  if (a.title.length < 25 || !/^https?:\/\//.test(a.url)) return false;
  if (BLOCKED.test(a.source) || JUNK.test(a.title)) return false;
  if (!Number.isFinite(a.date) || a.date > now + 36e5 || a.date < now - KEEP_DAYS * DAY) return false;
  if (!CORE.test(`${a.title} ${a.snippet ?? ""}`)) return false;
  if (a.focus === "wind") return true;
  if (!ENERGY.test(t)) return false;
  if (WEATHER.test(a.title) && !/\b(turbine|wind farm|offshore wind|wind power|wind energy)\b/i.test(t)) return false;
  return true;
}

// Offshore projects and gear that headlines name without saying "offshore".
const AT_SEA = /\b(Hornsea|Dogger Bank|OranjeWind|Borssele|Hollandse Kust|IJmuiden Ver|Nederwiek|Baltic Power|Baltica|Ba[lł]tyk|He Dreiht|Borkum Riffgrund|Gode Wind|Nordseecluster|Nordlicht|Sofia|East Anglia (ONE|TWO|THREE|Hub)|Norfolk (Vanguard|Boreas)|Moray (East|West)|Seagreen|Inch Cape|Neart na Gaoithe|Berwick Bank|Rampion|Triton Knoll|Walney|Empire Wind|Revolution Wind|Sunrise Wind|Vineyard Wind|Coastal Virginia|CVOW|South Fork|Atlantic Shores|Greater Changhua|Changhua|Hai Long|Formosa [1-4]|Yunlin|Fengmiao|Saint-Brieuc|F[ée]camp|Saint-Nazaire|Noirmoutier|Thor|Kriegers Flak|Horns Rev|Anholt|Vesterhav|Bornholm Energy Island|Princess Elisabeth|Hywind|Utsira Nord|S[øo]rlige Nordsj[øo] II|Star of the South|monopiles?|jack-?up|wind turbine installation vessel|WTIV|inter-?array|export cables?|seabed leas\w+|offshore substation)\b/i;
const ON_LAND = /\b(onshore|wind ?(farm|park|plant)s?|wind project|repower\w*|turbine (order|deal|contract|supply)s?|turbines? for|MW (of )?wind)\b/i;

// ---------- clustering ----------
const STOP = new Set("the a an and or of to in on for with at by from as is are was were be its it this that new says say said after over amid into up out not will has have had more than about against first plans plan set gets get wind energy power".split(" "));
function tokens(title) {
  return new Set(title.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9. ]+/g, " ").replace(/\.(?!\d)/g, " ").split(/\s+/).map((w) => (w.length > 4 && w.endsWith("s") ? w.slice(0, -1) : w)).filter((w) => w.length > 2 && !STOP.has(w)));
}
// Rare words (project names, companies, figures) count for more than common ones.
let IDF = new Map(), IDF_DEFAULT = 1, RARE = new Set();
function buildIdf(sets) {
  const df = new Map();
  for (const s of sets) for (const t of s) df.set(t, (df.get(t) ?? 0) + 1);
  IDF_DEFAULT = Math.log(1 + sets.length);
  IDF = new Map([...df].map(([t, n]) => [t, Math.log(1 + sets.length / n)]));
  const cap = Math.max(4, sets.length * 0.012);
  RARE = new Set([...df].filter(([t, n]) => n <= cap && /[a-z]{4}/.test(t)).map(([t]) => t));
}
const w = (t) => IDF.get(t) ?? IDF_DEFAULT;
function similar(a, b) {
  let inter = 0, count = 0, union = 0;
  for (const t of a) { union += w(t); if (b.has(t)) { inter += w(t); count++; } }
  for (const t of b) if (!a.has(t)) union += w(t);
  if (count < 2) return false;
  if (inter / union >= 0.42) return true;
  // Same named project or deal told in different words: two shared rare names are enough.
  let rare = 0;
  for (const t of a) if (b.has(t) && RARE.has(t)) rare++;
  return rare >= 2 && inter / union >= 0.15;
}
const idOf = (title) => createHash("sha1").update([...tokens(title)].sort().join(" ")).digest("hex").slice(0, 12);
const isGN = (u) => u.includes("news.google.com");

// ---------- keyword classifier (always available; AI refines it when a key is set) ----------
const TOPIC_RULES = [
  ["Auctions & tenders", /\b(auction|tender|bid(s|ding|ders?)?|leas(e|ing) (round|sale|area)|allocation round|CfD|contracts? for difference|solicitation|awarded? (seabed|lease))\b/i],
  ["Legal & permitting", /\b(court|lawsuit|sues?|judge|ruling|appeal|injunction|permit(s|ting|ted)?|planning (consent|permission|approval)|consent(ed)?|environmental (approval|review|impact)|stop[- ]work|halt(s|ed)? (work|construction))\b/i],
  ["Policy & regulation", /\b(policy|policies|government|minist(er|ry)|legislation|law|bill|regulat\w+|subsid\w+|tax credit|tariffs?|target|mandate|ban(s|ned)?|moratorium|executive order|parliament|congress|commission|strategy|roadmap|election)\b/i],
  ["Finance & deals", /\b(acquir\w+|acquisition|merger|stake|sells?|sale of|buys?|divest\w+|financ\w+|loan|funding|investment|invests?|financial close|final investment decision|FID|raises?|bond|IPO|fund)\b/i],
  ["Corporate & earnings", /\b(earnings|profit|loss|revenue|results|quarter|Q[1-4]|guidance|CEO|chief executive|appoints?|layoffs?|job cuts|restructur\w+|bankrupt\w+|insolven\w+|order (intake|backlog)|impairment|write[- ]?down)\b/i],
  ["Supply chain & manufacturing", /\b(factory|plant|manufactur\w+|supply chain|port|vessel|shipyard|cables?|foundations?|monopiles?|blades? (factory|plant)|nacelle (factory|plant)|steel|rare earth|supplier)\b/i],
  ["Technology & turbines", /\b(turbine (model|platform|prototype|order)|prototype|MW turbine|\d+\s?MW|rotor|blade|drivetrain|patent|innovation|technology|digital|AI|drone|recycl\w+|largest turbine)\b/i],
  ["Grid & markets", /\b(grid|transmission|interconnector|curtail\w+|negative prices?|power prices?|electricity prices?|PPA|power purchase|market|capacity market|storage)\b/i],
  ["Environment & community", /\b(whales?|birds?|bats?|wildlife|fishing|fisher\w+|community|residents?|protest|opposition|landscape|noise|biodiversity)\b/i],
  ["Research & data", /\b(report|study|analysis|forecast|outlook|data|statistics|record (output|generation|high)|capacity (additions|installed)|survey)\b/i],
  ["Projects & construction", /\b(project|wind ?farm|construction|install\w+|commission\w+|first power|completed?|online|operational|GW|MW|repower\w+|decommission\w+)\b/i],
];
const BIG = /\b(billion|\bbn\b|\d+(\.\d+)?\s?GW|final investment decision|FID|cancel\w*|scrap\w*|halt\w*|ban(s|ned)?|moratorium|approv\w+|award\w*|record|bankrupt\w+|insolven\w+|lawsuit|court|acquir\w+|merger|tariffs?|executive order|first power|world'?s (largest|biggest|first))\b/gi;

export function classifyKeywords(it) {
  const t = `${it.title} ${it.snippet ?? ""}`;
  let segment = "Renewables (general)";
  if (/\bfloating (offshore )?(wind|turbine|platform|foundation)/i.test(t)) segment = "Floating wind";
  else if (/\boffshore\b/i.test(t) && WINDY.test(t)) segment = "Offshore wind";
  else if (/\bonshore\b/i.test(t)) segment = "Onshore wind";
  else if (WINDY.test(t)) segment = "Wind (general)";
  else if (/\b(solar|pv|photovoltaic)\b/i.test(t)) segment = "Solar";
  else if (/\b(battery|batteries|storage|BESS)\b/i.test(t)) segment = "Storage";
  else if (/\b(hydrogen|electrolys\w+)\b/i.test(t)) segment = "Hydrogen";
  else if (/\b(grid|transmission|interconnector)\b/i.test(t)) segment = "Grid";

  const topic = TOPIC_RULES.find(([, re]) => re.test(t))?.[0] ?? "Other";
  const countries = COUNTRY_MATCHERS.filter((m) => m.ci.test(it.title) || m.cs?.test(it.title)).map((m) => m.name);
  if (!countries.length) countries.push(...COUNTRY_MATCHERS.filter((m) => m.ci.test(t) || m.cs?.test(t)).map((m) => m.name).slice(0, 2));
  const specific = countries.filter((c) => c !== "European Union");
  const list = (specific.length ? countries : countries).slice(0, 4);
  const regions = [...new Set(list.map(regionOf))];
  const region = regions.length === 1 ? regions[0] : "Global";
  const companies = COMPANY_MATCHERS.filter((m) => m.res.some((r) => r.test(t))).map((m) => m.name).slice(0, 5);

  const wind = /wind/i.test(segment);
  let score = wind ? 48 : 30;
  if (TIER1.test(it.source)) score += 8;
  score += Math.min(18, new Set((t.match(BIG) ?? []).map((s) => s.toLowerCase())).size * 6);
  if (segment === "Offshore wind" || segment === "Floating wind") score += 4;
  if (topic === "Policy & regulation" || topic === "Auctions & tenders") score += 4;
  return { segment, topic, region, countries: list, companies, score: Math.min(score, 90), brief: it.snippet ? clip(it.snippet.replace(/\s*The post .{0,200}? appeared first on .*$/i, "").replace(/\s*(Read more|Continue reading).*$/i, ""), 420) : "" };
}

// ---------- main ----------
async function loadStore() {
  try { return JSON.parse(await readFile(STORE, "utf8")); } catch { return { items: [] }; }
}

async function main() {
  const store = await loadStore();
  const sources = [...SEARCHES, ...FEEDS, ...FOREIGN];
  let ok = 0;
  const raw = [];
  // Small concurrency so no single host sees a burst.
  const queue = [...sources];
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let src; (src = queue.shift()); ) {
      try {
        const got = parseFeed(await fetchText(src.url), src);
        raw.push(...got); ok++;
      } catch (e) {
        console.warn(`! ${src.name}: ${e.message}`);
      }
      await new Promise((r) => setTimeout(r, 400));
    }
  }));
  console.log(`sources ok ${ok}/${sources.length}, raw articles ${raw.length}`);
  if (!ok || !raw.length) throw new Error("No source answered; keeping the previous edition.");

  // Existing clusters still inside the window.
  const items = store.items.filter((it) => Date.parse(it.date) > now - KEEP_DAYS * DAY);
  for (const it of items) it._t = tokens(it.title);
  const seenUrls = new Set(items.flatMap((it) => [it.url, ...(it.sources ?? []).map((s) => s.u)]));

  const tr = await translateTitles(raw.filter((a) => a.lang), store.meta);
  console.log(`translated headlines ${tr.done}${tr.failed ? `, ${tr.failed} failed` : ""}`);
  const fresh = raw.filter((a) => !a.lang || a.tr).filter(relevant).sort((a, b) => a.date - b.date);
  for (const a of fresh) a._t = tokens(a.title);
  buildIdf([...items.map((it) => it._t), ...fresh.map((a) => a._t)]);
  let added = 0;
  for (const a of fresh) {
    if (seenUrls.has(a.url)) continue;
    seenUrls.add(a.url);
    const t = a._t;
    if (t.size < 3) continue;
    const hit = items.find((it) => Math.abs(Date.parse(it.date) - a.date) < 4 * DAY && similar(it._t, t));
    if (hit) {
      const names = new Set([hit.source, ...(hit.sources ?? []).map((s) => s.n)]);
      if (names.has(a.source)) continue;
      // Prefer a direct publisher link and a specialist outlet as the headline source.
      const better = !a.lang && (isGN(hit.url) && !isGN(a.url)) || (!TIER1.test(hit.source) && TIER1.test(a.source) && isGN(hit.url) === isGN(a.url));
      hit.sources ??= [];
      if (better) {
        hit.sources.unshift({ n: hit.source, u: hit.url });
        Object.assign(hit, { source: a.source, url: a.url, title: a.title, snippet: a.snippet || hit.snippet });
      } else hit.sources.push({ n: a.source, u: a.url, ...(a.lang ? { l: a.lang } : {}) });
      hit.n = names.size + 1;
      hit.sources = hit.sources.slice(0, 8);
      if (!hit.snippet && a.snippet) hit.snippet = a.snippet;
      continue;
    }
    items.push({ id: idOf(a.title), title: a.title, url: a.url, source: a.source, date: new Date(a.date).toISOString(), seen: new Date(now).toISOString(), snippet: a.snippet, n: 1, ...(a.lang ? { lang: a.lang, orig: a.orig } : {}), _t: t });
    added++;
  }

  // Classify: keywords for everything new, then AI on top when a key is available.
  for (const it of items) if (!it.cls) Object.assign(it, classifyKeywords(it), { cls: "kw" });
  const pending = items.filter((it) => it.cls === "kw" && Date.parse(it.date) > now - 3 * DAY).sort((a, b) => Date.parse(b.date) - Date.parse(a.date)).slice(0, 200);
  const ai = await classifyWithAI(pending);
  const mode = ai.enabled && !ai.failed ? "ai" : items.some((it) => it.cls === "ai") && ai.enabled ? "ai" : "keywords";
  console.log(`new stories ${added}, total ${items.length}, AI: ${ai.enabled ? `${ai.done} classified${ai.failed ? `, ${ai.failed} left for next run` : ""}` : "off (no key)"}`);

  store.meta ??= {};
  const facts = await addFactSheets(items, store.meta);
  if (facts.enabled) console.log(`fact sheets added ${facts.done} (today ${store.meta.factsCount})`);

  const lk = await lookupProjects(items, store.meta);
  console.log(`project lookups ${lk.tried}: ${lk.wiki} with a public record, ${lk.geo} placed by region`);
  const en = await enrich(items);
  console.log(`publisher pages ${en.tried}: links ${en.links}, summaries ${en.briefs}, pictures ${en.images}, articles read ${en.read}`);
  // Outlet names written in another script get an English reading next to the original.
  let named = 0;
  for (const it of items) {
    if (!it.lang || it.srcEn !== undefined || !/[^\u0000-\u024F]/.test(it.source)) continue;
    const key = `s|${it.source}`;
    if (!(key in store.meta.tr) && named < 80) {
      named++;
      try { store.meta.tr[key] = (await translateText(it.source, it.lang)).trim(); } catch { continue; }
      await new Promise((r) => setTimeout(r, 120));
    }
    const en2 = store.meta.tr[key];
    if (en2 !== undefined) it.srcEn = en2 && en2.toLowerCase() !== it.source.toLowerCase() ? en2 : "";
  }

  // Normalise fields against the vocabulary.
  for (const it of items) {
    // Off-topic items that slipped in through a broad search.
    if (!CORE.test(`${it.title} ${it.brief ?? ""}`)) it.hidden = true;
    if (!SEGMENTS.includes(it.segment)) it.segment = "Renewables (general)";
    if (it.cls === "kw") {
      // A wind farm that is not at sea is on land: say so, instead of leaving it as plain "wind".
      if (it.segment === "Wind (general)" || it.segment === "Onshore wind" || it.segment === "Renewables (general)") {
        if (AT_SEA.test(it.title)) it.segment = "Offshore wind";
        else if (it.segment === "Wind (general)" && ON_LAND.test(it.title) && !/\b(sea|marine|maritime|coast\w*|waters|port)\b/i.test(it.title)) it.segment = "Onshore wind";
      }
      // Countries named in the headline outrank any picked up from the summary.
      const named = COUNTRY_MATCHERS.filter((m) => m.ci.test(it.title) || m.cs?.test(it.title)).map((m) => m.name);
      if (named.length && (it.countries ?? []).some((c) => !named.includes(c))) { it.countries = named.slice(0, 4); const rs = [...new Set(named.map(regionOf))]; it.region = rs.length === 1 ? rs[0] : "Global"; }
    }
    if (!TOPICS.includes(it.topic)) it.topic = "Other";
    it.countries = [...new Set((it.countries ?? []).filter((c) => COUNTRIES[c]))].slice(0, 5);
    // No country in the headline: fall back to the project record, the summary,
    // the outlet's national web address, then the language it was written in.
    if (!it.countries.length) {
      const text = `${it.title} ${it.source ?? ""} ${it.brief ?? ""} ${it.facts?.country ?? ""} ${it.facts?.location ?? ""} ${it.geo?.label ?? ""}`;
      const found = COUNTRY_MATCHERS.filter((m) => m.ci.test(text) || m.cs?.test(text)).map((m) => m.name).filter((c) => c !== "European Union").slice(0, 2);
      let host = ""; try { host = new URL(it.url).hostname; } catch {}
      const byTld = TLD_COUNTRY[host.split(".").pop()], byLang = LANG_COUNTRY[it.lang];
      const guess = found.length ? found : [byTld, byLang].filter((c) => c && COUNTRIES[c]).slice(0, 1);
      if (guess.length) { it.countries = guess; if (!REGIONS.includes(it.region) || it.region === "Global") it.region = regionOf(guess[0]) ?? it.region; }
    }
    if (!REGIONS.includes(it.region)) it.region = "Global";
    it.companies = [...new Set(it.companies ?? [])].slice(0, 5);
    it.score = Math.max(0, Math.min(100, Math.round(it.score ?? 0)));
  }

  // Same event told by several outlets in different words (or languages): keep one, list the rest under it.
  const figs = (t) => { const out = new Set(); for (const m of t.replace(/,(\d{3})/g, "$1").matchAll(/(\d+(?:\.\d+)?)\s*-?\s*(gw|mw|kv|gwh|mwh|billion|bn|million|mn|trillion|crore)\b/gi)) { let n = parseFloat(m[1]), u = m[2].toLowerCase(); if (u === "mw" && n >= 1000) { n /= 1000; u = "gw"; } if (u === "bn") u = "billion"; if (u === "mn") u = "million"; out.add(Math.round(n * 100) / 100 + u); } return out; };
  const share = (a, b) => { let n = 0; for (const x of a) if (b.has(x)) n++; return n; };
  const sameEvent = (a, b) => {
    if (Math.abs(a._d - b._d) > 3 * DAY) return false;
    const words = [...a._t].filter((t) => b._t.has(t) && !/^\d/.test(t)), r = words.filter((t) => RARE.has(t)).length, w = words.length;
    const f = share(a._f, b._f), c = share(a._c, b._c), k = share(a._k, b._k);
    const sim = cosine(a._v, b._v);
    // Two different sizes or sums in the same unit mean two different stories.
    const unit = (x) => x.replace(/^[\d.]+/, ""), ua = new Set([...a._f].map(unit));
    if (!f && [...b._f].some((x) => ua.has(unit(x)))) return false;
    if (sim !== null) {
      // The headline model reads meaning: near-identical sense is enough; a looser match needs a shared figure, company or name.
      if (sim >= 0.76) return true;
      if (sim < 0.56) return false;
      if (sim >= 0.62 && (f >= 1 || c >= 1 || r >= 2)) return true;
    }
    // Three uncommon names in common, in the same country, is the same affair whatever the wording.
    if (r >= 3 && k >= 1 && (sim === null || sim >= 0.4)) return true;
    if (r >= 1 && w >= 3 && c >= 1) return true;
    return (f >= 1 && (r >= 1 || c >= 1)) || (f >= 1 && k >= 1 && a.segment === b.segment && w >= 2) || (r >= 2 && w >= 3 && c >= 1) || (r >= 2 && w >= 4 && k >= 1);
  };
  const live = items.filter((it) => !it.hidden && Date.parse(it.date) > now - 8 * DAY);
  for (const it of live) Object.assign(it, { _d: Date.parse(it.date), _f: figs(it.title), _c: new Set(it.companies), _k: new Set(it.countries) });
  const meaning = await embedTitles(live);
  const leads = []; let folded = 0;
  const fold = (lead, it) => {
    const have = new Set([lead.source, ...(lead.sources ?? []).map((x) => x.n)]);
    lead.sources ??= [];
    for (const x of [{ n: it.source, u: it.url, ...(it.lang ? { l: it.lang } : {}) }, ...(it.sources ?? [])]) if (!have.has(x.n)) { have.add(x.n); lead.sources.push(x); }
    lead.n = Math.max(lead.n ?? 1, have.size); lead.sources = lead.sources.slice(0, 12);
    for (const k of ["brief", "img", "facts", "geo", "x"]) if (!lead[k] && it[k]) lead[k] = it[k];
    if (!lead.countries.length && it.countries.length) { lead.countries = it.countries; lead.region = it.region; }
    lead.score = Math.max(lead.score, it.score);
    it.hidden = true; it.dup = lead.id; folded++;
  };
  // With an AI key, Claude decides which headlines report the same event; the word rules below are the fallback.
  const recent = live.filter((it) => it._d > now - 4 * DAY).sort((a, b) => a._d - b._d).slice(-900);
  const unchecked = new Set(recent.filter((it) => !it.gp).sort((a, b) => b._d - a._d).slice(0, 400));
  const grouped = await groupWithAI(recent, (it) => unchecked.has(it));
  if (grouped.enabled) {
    const byId = new Map(items.map((it) => [it.id, it]));
    const root = (it) => { for (let i = 0; it.dup && byId.get(it.dup) && i < 10; i++) it = byId.get(it.dup); return it; };
    for (const i of grouped.decided) recent[i].gp = 1;
    for (const [i, j] of grouped.pairs) {
      const a = root(recent[i]), b = root(recent[j]);
      if (a === b) continue;
      // Keep the specialist, English-language, most-carried version as the headline.
      const rank = (x) => (TIER1.test(x.source) ? 4 : 0) + (x.lang ? 0 : 2) + Math.min(1.9, (x.n ?? 1) / 10);
      const [lead, other] = rank(a) >= rank(b) ? [a, b] : [b, a];
      fold(lead, other);
    }
    console.log(`AI grouping: ${grouped.decided.size} headlines checked, ${folded} folded into another story`);
  }
  for (const it of grouped.enabled ? [] : live.sort((a, b) => (TIER1.test(b.source) - TIER1.test(a.source)) || (!!a.lang - !!b.lang) || ((b.n ?? 1) - (a.n ?? 1)) || (b.score - a.score))) {
    const lead = leads.find((l) => sameEvent(l, it));
    if (!lead) { leads.push(it); continue; }
    fold(lead, it);
  }
  console.log(`same-event stories folded together: ${folded} (${meaning ? "by meaning" : "by words"})`);
  // Round-ups, opinion and promotional pieces rank below news.
  const SOFT = /\b(top \d+|\d+ (stories|things|ways|reasons|trends)|year in review|review of 20\d\d|recap|round-?up|wrap|commentary|opinion|editorial|explainer|podcast|webinar|interview|awards?|infographics?|what to (know|watch|expect)|here'?s (why|what|how))\b|\?$/i;

  store.meta.auctions ??= {};
  const auctions = updateLedger(store.meta.auctions, items, now);
  console.log(`auction ledger: ${auctions.length} rounds on record`);

  const clean = items.map(({ _t, _d, _f, _c, _k, _v, ...it }) => it).sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
  await mkdir(new URL("docs/data/", ROOT), { recursive: true });
  await writeFile(STORE, JSON.stringify({ meta: store.meta, items: clean }));
  const published = clean.filter((it) => !it.hidden).map(({ snippet, seen, cls, hidden, lk, rs, im, ft, dup, gp, ...it }) => ({ ...it, score: Math.max(0, it.score - (SOFT.test(it.title) ? 14 : 0)), ...(GLOBAL.test(String(it.source).trim()) && !it.lang ? { g: WIND_NEWS.test(it.title) ? 2 : 1 } : {}) }));
  await writeFile(OUT, JSON.stringify({ generated: new Date(now).toISOString(), mode, sourcesOk: ok, sourcesTotal: sources.length, items: published, auctions }));
  console.log(`published ${published.length} stories (${mode})`);
  await morning(published, now);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) main().catch((e) => { console.error(e.message); process.exit(1); });

// ---------- morning brief: the ten wind stories of the day, frozen once each morning ----------
const WIND_NEWS = /\b(offshore wind|onshore wind|floating wind|wind[- ]?(farm|park|power|energy|turbine|project|industry|sector|developer|auction|capacity)s?|turbine (maker|order)s?|Vestas|Siemens Gamesa|Nordex|Goldwind|Mingyang|[ØO]rsted)\b/i;
async function morning(published, now) {
  const FILE = new URL("docs/data/morning.json", ROOT);
  const local = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" }).formatToParts(new Date(now));
  const part = (t) => local.find((x) => x.type === t).value, day = `${part("year")}-${part("month")}-${part("day")}`;
  let prev = null;
  try { prev = JSON.parse(await readFile(FILE, "utf8")); } catch {}
  if (prev?.day === day || (prev && +part("hour") < 7)) return;
  const first = (t) => { const m = String(t ?? "").replace(/\s+/g, " ").trim().match(/^.{40,220}?[.!?](?=\s|$)/); const all = String(t ?? "").replace(/\s+/g, " ").trim(); return m ? m[0] : all.length > 200 ? all.slice(0, 200).replace(/\s+\S*$/, "") + "…" : all; };
  const fact = (it) => { const f = it.facts; if (!f) return ""; return [f.project, f.capacity_mw ? `${f.capacity_mw.toLocaleString("en-GB")} MW` : "", f.status, [f.location, f.country].filter(Boolean).join(", ")].filter(Boolean).join(" · "); };
  const tidy = (x) => (!x || /[.!?…]$/.test(x) ? x : x.replace(/\s+\S*$/, "") + "…");
  const line = (it) => tidy(first(it.brief)) || fact(it) || [it.topic !== "Other" ? it.topic : "", (it.companies ?? []).slice(0, 3).join(", ")].filter(Boolean).join(" · ");
  const pool = published.filter((it) => /wind/i.test(it.segment) && now - Date.parse(it.date) < 30 * 36e5)
    .map((it) => ({ it, s: it.score + Math.min(20, 5 * ((it.n ?? 1) - 1)) + (it.brief ? 5 : 0) + (it.facts ? 3 : 0) + (it.g === 2 ? 20 : 0) }))
    .sort((a, b) => b.s - a.s);
  const COMMON = new Set("wind farm farms offshore onshore energy power project projects turbine turbines new with from for the and its into will more than first gw mw renewable renewables capacity plan plans".split(" "));
  const words = (t) => new Set(t.toLowerCase().normalize("NFD").replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter((w) => w.length > 2 && !COMMON.has(w)));
  const picks = [], perCountry = new Map(), seen = [];
  for (const { it } of pool) {
    const w = words(it.title);
    if (seen.some((o) => [...w].filter((x) => o.has(x)).length >= 2)) continue;
    seen.push(w);
    const c = it.countries?.[0] ?? "";
    if (c && (perCountry.get(c) ?? 0) >= 3) continue;
    perCountry.set(c, (perCountry.get(c) ?? 0) + 1);
    picks.push({ id: it.id, title: it.title, url: it.url, source: it.source, date: it.date, where: (it.countries ?? []).slice(0, 2).join(", ") || it.region || "", segment: it.segment, point: line(it).length > 14 ? line(it) : "" });
    if (picks.length === 10) break;
  }
  if (picks.length < 5 && prev) return;
  await writeFile(FILE, JSON.stringify({ day, made: new Date(now).toISOString(), items: picks }));
  console.log(`morning brief for ${day}: ${picks.length} stories`);
}
