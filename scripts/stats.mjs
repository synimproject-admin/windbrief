// Wind energy statistics for the Data tab. Reads open sources once a day and writes docs/data/stats.json.
// Every block fails on its own: if one source is down, the previous figures for that block are kept.
import { readFileSync, writeFileSync } from "node:fs";
import { regionOf } from "./taxonomy.mjs";

const OUT = new URL("../docs/data/stats.json", import.meta.url);
const UA = { "User-Agent": "Mozilla/5.0 (compatible; wind-stats)" };
const Y0 = 2000;
const world = JSON.parse(readFileSync(new URL("../docs/world.json", import.meta.url)));
let old = null;
try { old = JSON.parse(readFileSync(OUT)); } catch {}
if (old && !process.argv.includes("--force") && Date.now() - Date.parse(old.checked) < 20 * 36e5) { console.log("Statistics are fresh; nothing to do."); process.exit(0); }

const get = async (url, opt = {}) => { const r = await fetch(url, { ...opt, headers: { ...UA, ...opt.headers }, signal: AbortSignal.timeout(120000) }); if (!r.ok) throw new Error(`${r.status} ${url}`); return r; };
function csv(text) {
  const rows = []; let row = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) { const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true; else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n") { row.push(cell.replace(/\r$/, "")); rows.push(row); row = []; cell = ""; } else cell += c; }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}
const table = (text) => { const [head, ...rows] = csv(text.replace(/^\ufeff/, "")); return rows.filter((r) => r.length > 1).map((r) => Object.fromEntries(head.map((k, i) => [k, r[i]]))); };
const num = (v) => (v == null || v === "" || !Number.isFinite(+v) ? null : +v);
const r3 = (v) => (v == null ? null : Math.round(v * 1000) / 1000);

// Names as used across WindBrief and on its map.
const NAME = { BIH: "Bosnia and Herzegovina", CZE: "Czech Republic", TUR: "Turkey", VNM: "Vietnam", TWN: "Taiwan", TZA: "Tanzania", PHL: "Philippines", LAO: "Laos", CIV: "Côte d'Ivoire", COD: "DR Congo", HKG: "Hong Kong", MAC: "Macao", REU: "Réunion", PSE: "Palestine", SWZ: "eSwatini", GNQ: "Eq. Guinea", CAF: "Central African Rep.", SSD: "S. Sudan", SLB: "Solomon Is.", BRN: "Brunei", FLK: "Falkland Is." };
const GEM = { Macedonia: "North Macedonia", Türkiye: "Turkey", "Viet Nam": "Vietnam", Czechia: "Czech Republic", "The Gambia": "Gambia" };
const REG = { FSM: "Asia-Pacific", REU: "Middle East & Africa", MUS: "Middle East & Africa", CPV: "Middle East & Africa", SYC: "Middle East & Africa", FRO: "Europe", MLT: "Europe", ABW: "Latin America", BES: "Latin America", CUW: "Latin America", GLP: "Latin America", MTQ: "Latin America", FLK: "Latin America", GRL: "Europe", GUF: "Latin America", GUM: "Asia-Pacific", NCL: "Asia-Pacific", FJI: "Asia-Pacific", VUT: "Asia-Pacific", WSM: "Asia-Pacific", HKG: "Asia-Pacific" };
const BY_CONT = { Africa: "Middle East & Africa", "Middle East": "Middle East & Africa", Europe: "Europe", Asia: "Asia-Pacific", Oceania: "Asia-Pacific", "Latin America and Caribbean": "Latin America", "North America": "North America" };

const GROUP = { World: "WLD", EU: "EUU", G20: "G20", OECD: "OECD" };
const blocks = {}, failed = [];
const block = async (name, fn) => { try { blocks[name] = await fn(); console.log("ok  ", name); } catch (e) { failed.push(name); blocks[name] = old?.blocks?.[name] ?? null; console.error("FAIL", name, e.message); } };

await Promise.all([
  // Capacity, onshore and offshore apart: IRENA. Table and codes change with each edition, so they are looked up.
  block("irena", async () => {
    const base = "https://pxweb.irena.org/api/v1/en/IRENASTAT/Power%20Capacity%20and%20Generation";
    const t = (await (await get(base)).json()).find((x) => /^Country_ELECSTAT/.test(x.id));
    const meta = await (await get(`${base}/${t.id}`)).json();
    const v = (re) => meta.variables.find((x) => re.test(x.code)), code = (va, re) => va.values[va.valueTexts.findIndex((x) => re.test(x))];
    const area = v(/country/i), tech = v(/tech/i), type = v(/data type/i), grid = v(/grid/i), year = v(/year/i);
    const on = code(tech, /^onshore wind/i), off = code(tech, /^offshore wind/i);
    const sel = (va, values) => ({ code: va.code, selection: { filter: "item", values } });
    const js = await (await get(`${base}/${t.id}`, { method: "POST", body: JSON.stringify({ query: [sel(area, area.values), sel(tech, [on, off]), sel(type, [code(type, /capacity/i)]), sel(grid, [code(grid, /^all$/i)]), sel(year, year.values)], response: { format: "json" } }) })).json();
    const years = year.valueTexts.map(Number), res = {}, idx = Object.fromEntries(js.columns.filter((c) => c.type !== "c").map((c, i) => [c.code, i]));
    for (const d of js.data) { const iso = d.key[idx[area.code]], k = d.key[idx[tech.code]] === on ? "on" : "off", y = years[year.values.indexOf(d.key[idx[year.code]])];
      ((res[iso] ??= { n: area.valueTexts[area.values.indexOf(iso)] })[k] ??= Array(years.length).fill(0))[y - Y0] = r3((num(d.values[0]) ?? 0) / 1000); }
    if (Object.keys(res).length < 100) throw new Error("too few countries");
    return { edition: t.updated.slice(0, 10), last: Math.max(...years), rows: Object.fromEntries(Object.entries(res).filter(([, x]) => [...(x.on ?? []), ...(x.off ?? [])].some((g) => g > 0))) };
  }),
  // Generation and share of the mix, by year: Ember.
  block("ember", async () => {
    const res = {}; let last = 0;
    for (const r of table(await (await get("https://files.ember-energy.org/public-downloads/generation/outputs/release_generation_yearly_global.csv")).text())) {
      if (r["Electricity source"] !== "Wind") continue;
      const key = r["ISO 3 code"] || GROUP[r.Area]; if (!key) continue;
      const y = +r.Year, o = (res[key] ??= { n: r.Area, c: BY_CONT[r.Continent ?? r["Ember region"]], eu: r["EU member"] === "True", g20: r["G20 member"] === "True", oecd: r["OECD member"] === "True", twh: [], sh: [], gw: [] });
      const g = num(r["Generation (TWh)"]);
      o.twh[y - Y0] = r3(g); o.sh[y - Y0] = r3(num(r["Share of generation (%)"])); o.gw[y - Y0] = r3(num(r["Capacity (GW)"])); if (g != null && key === "WLD") last = Math.max(last, y);
    }
    if (!res.WLD || !last) throw new Error("no world row");
    return { last, rows: res };
  }),
  block("monthly", async () => {
    const res = {}, from = `${new Date().getFullYear() - 4}-01`;
    for (const r of table(await (await get("https://files.ember-energy.org/public-downloads/generation/outputs/release_generation_monthly_global.csv")).text())) {
      if (r["Electricity source"] !== "Wind" || r.Date.slice(0, 7) < from) continue;
      const key = r["ISO 3 code"] || GROUP[r.Area]; if (!key) continue;
      const g = num(r["Generation (TWh)"]); if (g != null) (res[key] ??= []).push([r.Date.slice(0, 7), r3(g), r3(num(r["Share of generation (%)"]))]);
    }
    if (!res.WLD) throw new Error("no world row");
    for (const k in res) res[k].sort((a, b) => (a[0] < b[0] ? -1 : 1));
    return res;
  }),
  block("targets", async () => {
    const res = {};
    for (const r of table(await (await get("https://files.ember-energy.org/public-downloads/res_tracker/outputs/chart_res_tracker_data_tool_csv.csv")).text()))
      if (r.TECHNOLOGY === "Wind" && r.VALUE_TYPE === "targets" && +r.YEAR === 2030 && num(r.CAPACITY_GW)) res[r.COUNTRY_CODE] = r3(+r.CAPACITY_GW);
    if (Object.keys(res).length < 20) throw new Error("too few targets");
    // Spain's plan (BOE-A-2024-19048) states 62 GW with the 3 GW offshore already inside; Ember adds them on top.
    if (res.ESP) res.ESP = 62;
    return res;
  }),
  block("pipeline", async () => {
    const rows = csv(await (await get("https://docs.google.com/spreadsheets/d/1q89UKfHE21hFEySRKS7PuO2JTN7rGu0zfXvDJU2smHg/export?format=csv&gid=0")).text());
    const hi = rows.findIndex((r) => r[0] === "Country/Area" && r[1] === "Operating"), head = rows[hi], at = (k) => head.findIndex((x) => x === k), n = (v) => +String(v ?? "0").replace(/,/g, "") || 0;
    if (hi < 0 || !/capacity/i.test(rows[0][0])) throw new Error("unexpected layout");
    const res = {}; for (const r of rows.slice(hi + 1)) if (r[0]) res[GEM[r[0]] ?? r[0]] = [n(r[at("Construction")]), n(r[at("Pre-construction")]), n(r[at("Announced")])].map((x) => r3(x / 1000));
    return { edition: rows[1][0].replace(/^.*,\s*/, ""), rows: res };
  }),
  block("lcoe", async () => {
    const res = {};
    for (const r of table(await (await get("https://ourworldindata.org/grapher/levelized-cost-of-energy.csv?csvType=full")).text())) {
      const key = r.Code === "OWID_WRL" || r.Entity === "World" ? "WLD" : r.Code; if (!key || +r.Year < 2010) continue;
      const a = num(r["Onshore wind"]), b = num(r["Offshore wind"]); if (a == null && b == null) continue;
      (res[key] ??= []).push([+r.Year, a && r3(a * 1000), b && r3(b * 1000)]);
    }
    if (!res.WLD) throw new Error("no world row");
    return res;
  }),
  block("makers", async () => {
    const short = (m) => (/vestas/i.test(m) ? "Vestas" : /^ge |^ge$|general electric/i.test(m) ? "GE Vernova" : /siemens|gamesa/i.test(m) ? "Siemens Gamesa" : /nordex|acciona/i.test(m) ? "Nordex Acciona" : "Other makers");
    const res = {};
    for (const t of await (await get("https://energy.usgs.gov/api/uswtdb/v1/turbines?select=t_cap,t_manu,p_year")).json())
      if (t.p_year >= 2010 && t.t_cap > 0) (res[t.p_year] ??= {})[short(t.t_manu ?? "")] = (res[t.p_year]?.[short(t.t_manu ?? "")] ?? 0) + t.t_cap / 1e6;
    for (const y in res) for (const m in res[y]) res[y][m] = r3(res[y][m]);
    if (Object.keys(res).length < 10) throw new Error("too few years");
    return res;
  }),
]);

if (!blocks.irena || !blocks.ember) { console.error("Capacity or generation missing; keeping the previous file."); process.exit(1); }
const n = blocks.irena.last - Y0 + 1, fill = (a) => Array.from({ length: n }, (_, i) => a?.[i] ?? 0), gaps = (a) => Array.from({ length: n }, (_, i) => a?.[i] ?? null);
const countries = [];
for (const [iso, c] of Object.entries(blocks.irena.rows)) {
  const e = blocks.ember.rows[iso], name = NAME[iso] ?? (world[e?.n] ? e.n : e?.n ?? c.n);
  countries.push({ n: name, iso, r: regionOf(name) ?? REG[iso] ?? e?.c ?? "Other", g: [e?.eu && "EU", e?.g20 && "G20", e?.oecd && "OECD"].filter(Boolean), on: fill(c.on), off: fill(c.off), twh: gaps(e?.twh), sh: gaps(e?.sh), t30: blocks.targets?.[iso] ?? null, pipe: blocks.pipeline?.rows?.[name] ?? null });
}
const sum = (k) => Array.from({ length: n }, (_, i) => r3(countries.reduce((a, c) => a + c[k][i], 0)));
const w = blocks.ember.rows.WLD;
const out = {
  checked: new Date().toISOString(), failed, y0: Y0, last: blocks.irena.last, irenaEdition: blocks.irena.edition, pipeEdition: blocks.pipeline?.edition ?? null,
  world: { n: "World", iso: "WLD", on: sum("on"), off: sum("off"), twh: gaps(w.twh), sh: gaps(w.sh), t30: null, pipe: blocks.pipeline?.rows?.["Global Total"] ?? null },
  countries: countries.sort((a, b) => b.on[n - 1] + b.off[n - 1] - a.on[n - 1] - a.off[n - 1]),
  groups: Object.fromEntries(["EUU", "G20", "OECD"].filter((k) => blocks.ember.rows[k]).map((k) => [k === "EUU" ? "EU" : k, { twh: gaps(blocks.ember.rows[k].twh), sh: gaps(blocks.ember.rows[k].sh) }])),
  monthly: Object.fromEntries(Object.entries(blocks.monthly ?? {}).filter(([k]) => ["WLD", "EUU", "G20", "OECD"].includes(k) || blocks.irena.rows[k])), lcoe: blocks.lcoe, makers: blocks.makers,
  emberGw: Object.fromEntries(Object.entries(blocks.ember.rows).map(([k, x]) => [k, x.gw[n - 1] ?? null]).filter(([, v]) => v)),
};
// The raw blocks stay only for the sources whose fallback cannot be rebuilt from the output.
out.blocks = { targets: blocks.targets, pipeline: blocks.pipeline, irena: failed.includes("irena") ? blocks.irena : undefined };
writeFileSync(OUT, JSON.stringify(out));
console.log(`${countries.length} countries, last year ${out.last}, ${(JSON.stringify(out).length / 1024).toFixed(0)} KB${failed.length ? ", kept old: " + failed.join(", ") : ""}`);
