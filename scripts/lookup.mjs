// Free project research: looks each wind story up on Wikipedia/Wikidata (capacity, owners, operator,
// commissioning, exact coordinates) and, failing that, places the region named in the headline with
// OpenStreetMap's geocoder. Needs no key. The AI fact sheets (facts.mjs) go deeper when enabled.
const UA = "WindBriefBot/1.0 (+https://synimproject-admin.github.io/windbrief/)";
const WIKI_PER_RUN = 30, GEO_PER_RUN = 15;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getJson(url) {
  const res = await fetch(url, { headers: { "user-agent": UA, accept: "application/json" }, signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}
const norm = (s) => s.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter(Boolean);
const GENERIC = new Set("wind farm farms offshore onshore project power station energy park windpark the of and phase i ii iii 1 2 3 a b c array floating".split(" "));

const WORDY = /^(Wind|Offshore|Onshore|Floating|Power|Energy|Farm|Farms|Project|Projects|Solar|Renewable|Renewables|Capacity|New|First|Major|Massive|Giant|Green|Clean|Stake|Deal|Contract|Auction|Tender|Govt|Government|Shares?|Stocks?|Billion|Million|Record|Plans?|Wins?|Awards?|Approves?|Total|Year|Week|Phase)$/;
// Likely project names: runs of capitalised words that are not generic industry terms.
function nameCandidates(title) {
  const out = [];
  for (const m of title.matchAll(/(?:[A-Z][\p{L}0-9'’-]+)(?:\s+(?:[A-Z][\p{L}0-9'’-]+|\d+))*/gu)) {
    const words = m[0].replace(/['’]s\b/g, "").split(/\s+/).filter((w) => !WORDY.test(w) && !/^\d+$/.test(w));
    if (words.length >= 1 && words.join(" ").length >= 5 && words.length <= 4) out.push(words.join(" "));
  }
  return [...new Set(out)].slice(0, 3);
}
async function wikiMatch(title) {
  const head = new Set(norm(title));
  for (const query of [title.slice(0, 200), ...nameCandidates(title).map((c) => `${c} wind farm`)]) {
    const s = await getJson(`https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&format=json&srlimit=4&srnamespace=0`);
    for (const r of s.query?.search ?? []) {
      if (!/wind|offshore/i.test(r.title) || /^(list of|wind power in|offshore wind power|wind farm$|wind turbine)/i.test(r.title)) continue;
      const key = norm(r.title.replace(/\(.*?\)/g, "")).filter((t) => !GENERIC.has(t));
      if (key.length && key.some((t) => t.length >= 4) && key.every((t) => head.has(t))) return r.title;
    }
    await sleep(150);
  }
  return null;
}

// Wikipedia's "Infobox power station" carries the technical sheet.
const clean = (v) => v.replace(/<ref[^>]*\/>|<ref[\s\S]*?<\/ref>/g, "").replace(/<br\s*\/?>/gi, ", ").replace(/<[^>]+>/g, "")
  .replace(/\{\{(?:convert|cvt)\|([\d.,]+)\|([^|}]+)[^}]*\}\}/gi, "$1 $2").replace(/\{\{(?:start date[^|]*|dts)\|(\d{4})(?:\|(\d+))?(?:\|(\d+))?[^}]*\}\}/gi, "$1")
  .replace(/\{\{(?:plainlist|ubl|unbulleted list|flatlist|hlist)\|?/gi, "").replace(/\{\{[^{}]*\}\}/g, "").replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1")
  .replace(/'{2,}/g, "").replace(/[{}]/g, "").replace(/^\s*\*\s*/gm, "").replace(/\s*\n\s*/g, ", ").replace(/\s+/g, " ").replace(/(, )+/g, ", ").replace(/^[, ]+|[, ]+$/g, "").slice(0, 220);
async function infobox(page) {
  const j = await getJson(`https://en.wikipedia.org/w/api.php?action=parse&page=${encodeURIComponent(page)}&prop=wikitext&section=0&format=json&redirects=1`);
  const w = j.parse?.wikitext?.["*"] ?? "";
  const out = {};
  for (const m of w.matchAll(/^\s*\|\s*([a-z_0-9]+)\s*=\s*([\s\S]*?)(?=^\s*\|\s*[a-z_0-9]+\s*=|^\}\})/gm)) { const v = clean(m[2]); if (v) out[m[1]] = v; }
  return out;
}

const UNIT = { watt: 1e-6, kilowatt: 1e-3, megawatt: 1, gigawatt: 1e3 };
async function wikiFacts(page) {
  const p = await getJson(`https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(page)}&prop=coordinates|pageprops|extracts&ppprop=wikibase_item&exintro=1&explaintext=1&exsentences=2&format=json&redirects=1`);
  const pg = Object.values(p.query?.pages ?? {})[0];
  if (!pg || pg.missing !== undefined) return null;
  const facts = {
    project: pg.title, capacity_mw: null, technology: null, status: null, country: null, location: null,
    lat: pg.coordinates?.[0]?.lat ?? null, lon: pg.coordinates?.[0]?.lon ?? null,
    owners: [], operator: null, turbines: null, grid: null, offtake: null, auction_name: null, auction_date: null, auction_volume: null, price: null,
    commissioning: null, investment: null, notes: (pg.extract ?? "").replace(/\s+/g, " ").trim().slice(0, 320) || null,
    sources: [{ title: `Wikipedia: ${pg.title}`, url: `https://en.wikipedia.org/wiki/${encodeURIComponent(pg.title.replace(/ /g, "_"))}` }],
    origin: "Wikipedia",
  };
  try {
    const ib = await infobox(pg.title);
    const cap = ib.ps_electrical_capacity?.replace(/,/g, "").match(/([\d.]+)\s*(GW|MW)?/i);
    if (cap) { const mw = parseFloat(cap[1]) * (/GW/i.test(cap[2] ?? "") ? 1000 : 1); if (mw > 0 && mw < 1e5) facts.capacity_mw = +mw.toFixed(1); }
    facts.status = ib.status ? ({ O: "Operational", U: "Under construction", P: "Proposed", D: "Decommissioned" }[ib.status] ?? ib.status) : null;
    facts.country = ib.country ?? null;
    facts.location = ib.location ?? null;
    if (ib.owner) facts.owners = ib.owner.split(/,\s*/).slice(0, 6).map((name) => ({ name, stake: null }));
    facts.operator = ib.operator ?? null;
    facts.turbines = [ib.ps_units_operational, ib.ps_units_planned && `${ib.ps_units_planned} planned`, ib.ps_units_manu_model].filter(Boolean).join(" · ") || null;
    facts.commissioning = ib.commissioned ?? null;
    facts.investment = ib.cost ?? null;
    facts.technology = ib.wind_farm_type ? `${ib.wind_farm_type[0].toUpperCase()}${ib.wind_farm_type.slice(1)} wind` : null;
    if (ib.construction_began && !facts.commissioning) facts.status ??= `Construction began ${ib.construction_began}`;
  } catch {}
  const qid = pg.pageprops?.wikibase_item;
  if (!qid) return facts;
  const e = (await getJson(`https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${qid}&props=claims&format=json`)).entities?.[qid];
  const claims = (pid) => (e?.claims?.[pid] ?? []).filter((c) => c.rank !== "deprecated").map((c) => c.mainsnak?.datavalue?.value).filter(Boolean);
  const ids = (pid) => claims(pid).map((v) => v.id).filter(Boolean);
  const power = claims("P2109")[0];
  const want = [...new Set([...ids("P127"), ...ids("P137"), ...ids("P17"), ...ids("P131"), ...ids("P206"), power?.unit?.split("/").pop()].filter((x) => /^Q\d+$/.test(x ?? "")))].slice(0, 40);
  const labels = {};
  if (want.length) {
    const l = await getJson(`https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${want.join("|")}&props=labels&languages=en&format=json`);
    for (const [id, v] of Object.entries(l.entities ?? {})) labels[id] = v.labels?.en?.value;
  }
  const names = (pid) => ids(pid).map((id) => labels[id]).filter(Boolean);
  if (power && !facts.capacity_mw) {
    const mult = UNIT[labels[power.unit?.split("/").pop()]];
    const mw = mult ? Math.abs(parseFloat(power.amount)) * mult : null;
    if (mw > 0 && mw < 1e5) facts.capacity_mw = +mw.toFixed(1);
  }
  if (!facts.owners.length) facts.owners = names("P127").slice(0, 6).map((name) => ({ name, stake: null }));
  facts.operator ??= names("P137").slice(0, 3).join(", ") || null;
  facts.country ??= names("P17")[0] ?? null;
  facts.location ??= [...names("P131"), ...names("P206")].slice(0, 2).join(", ") || null;
  const year = (pid) => claims(pid)[0]?.time?.match(/^\+(\d{4})/)?.[1] ?? null;
  facts.commissioning ??= year("P729") ?? year("P571");
  if (facts.lat == null) {
    const c = claims("P625")[0];
    if (c) { facts.lat = c.latitude; facts.lon = c.longitude; }
  }
  return facts;
}

// Region or town named in the headline: "in Bahia", "off Gippsland", "Scotland's ...".
const NOT_PLACE = /^(The|A|An|Its|His|Her|Their|Our|This|That|January|February|March|April|May|June|July|August|September|October|November|December|Q[1-4]|FY\d*|Europe|Asia|Africa|GW|MW|US|UK|EU)$/;
function placeIn(it) {
  const t = it.title;
  const cands = [];
  for (const m of t.matchAll(/\b(?:in|off|near|at|across|from)\s+((?:[A-Z][\p{L}'’.-]+)(?:\s+[A-Z][\p{L}'’.-]+){0,2})/gu)) cands.push(m[1]);
  const poss = t.match(/^((?:[A-Z][\p{L}.-]+)(?:\s+[A-Z][\p{L}.-]+)?)['’]s\b/u);
  if (poss) cands.push(poss[1]);
  const companies = new Set((it.companies ?? []).map((c) => c.toLowerCase()));
  for (const c of cands) {
    const name = c.replace(/['’]s$/, "").trim();
    if (name.split(" ").some((w) => WORDY.test(w)) || NOT_PLACE.test(name.split(" ")[0]) || companies.has(name.toLowerCase()) || (it.countries ?? []).includes(name)) continue;
    return name;
  }
  return null;
}

async function geocode(place, country, cache) {
  const q = country ? `${place}, ${country}` : place;
  if (q in cache) return cache[q];
  const r = await getJson(`https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&format=json&limit=1&accept-language=en`);
  const hit = r[0];
  cache[q] = hit && hit.importance >= 0.35 && ["boundary", "place", "natural"].includes(hit.class)
    ? { lat: +(+hit.lat).toFixed(4), lon: +(+hit.lon).toFixed(4), label: hit.display_name.split(",").slice(0, 2).join(",").trim() }
    : null;
  return cache[q];
}

export async function lookupProjects(items, meta) {
  meta.geo ??= {};
  const cutoff = Date.now() - 72 * 36e5;
  const todo = items.filter((it) => !it.lk && !it.hidden && it.facts == null && /wind/i.test(it.segment) && Date.parse(it.date) > cutoff)
    .sort((a, b) => b.score - a.score);
  let wiki = 0, geo = 0, geoCalls = 0, tried = 0;
  for (const it of todo) {
    if (tried >= WIKI_PER_RUN) break;
    tried++;
    try {
      const page = await wikiMatch(it.title);
      if (page) {
        const f = await wikiFacts(page);
        if (f) { it.facts = f; wiki++; }
      }
      if (!it.facts && geoCalls < GEO_PER_RUN) {
        const place = placeIn(it);
        if (place) {
          const country = (it.countries ?? []).find((c) => c !== "European Union");
          const cached = (country ? `${place}, ${country}` : place) in meta.geo;
          const g = await geocode(place, country, meta.geo);
          if (!cached) { geoCalls++; await sleep(1100); }
          if (g) { it.geo = g; geo++; }
        }
      }
      it.lk = 1;
    } catch (e) {
      console.warn(`! lookup failed (${e.message}); will retry`);
      await sleep(1500);
    }
    await sleep(250);
  }
  // Keep the geocoder cache small.
  const keys = Object.keys(meta.geo);
  if (keys.length > 600) for (const k of keys.slice(0, keys.length - 600)) delete meta.geo[k];
  return { tried, wiki, geo };
}
