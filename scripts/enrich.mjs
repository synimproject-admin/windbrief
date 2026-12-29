// Free enrichment: turns Google News redirect links into the publisher's own link and, where the
// publisher allows it, picks up the short description the publisher wrote for link previews.
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";
const PER_RUN = 60;
import { translateText } from "./translate.mjs";
import { COMPANY_MATCHERS, COUNTRY_MATCHERS, regionOf } from "./taxonomy.mjs";

// Picks figures and names out of the article text. Facts only: no sentence of the article is kept.
export function readFacts(text) {
  const uniq = (a, n) => [...new Set(a.map((x) => x.replace(/\s+/g, " ").trim()))].slice(0, n);
  const cap = uniq([...text.matchAll(/(?<![\d.,])(\d{1,3}(?:[.,]\d{3})*(?:\.\d+)?|\d+(?:[.,]\d+)?)\s?-?\s?(GWh|MWh|GW|MW|kV)\b/g)].map((m) => `${m[1]} ${m[2]}`), 6);
  const money = uniq([...text.matchAll(/(?:US\$|A\$|C\$|[$€£¥₹])\s?\d[\d.,]*\s?(?:trillion|billion|million|bn|mn|crore)\b|\b\d[\d.,]*\s(?:trillion|billion|million)\s(?:euros?|dollars|pounds|yuan|yen|won|rupees|kroner?|zloty|reais|pesos)\b/gi)].map((m) => m[0]), 4);
  const turbines = text.match(/\b(\d{1,4})\s+(?:offshore |onshore |floating |wind )*turbines\b/i)?.[1];
  const now = new Date().getFullYear();
  const years = uniq([...text.matchAll(/\b(?:by|in|from|until|before|during|for)\s+(20[2-4]\d)\b/gi)].map((m) => m[1]).filter((y) => +y >= now), 4).sort();
  const firms = COMPANY_MATCHERS.filter((m) => m.res.some((r) => r.test(text))).map((m) => m.name).slice(0, 8);
  const places = COUNTRY_MATCHERS.filter((m) => m.name !== "European Union").map((m) => ({ name: m.name, n: (text.match(new RegExp(m.ci.source, "giu")) ?? []).length + (m.cs ? (text.match(new RegExp(m.cs.source, "gu")) ?? []).length : 0) }))
    .filter((x) => x.n).sort((a, b) => b.n - a.n);
  const x = {};
  if (cap.length) x.cap = cap; if (money.length) x.money = money; if (turbines) x.turbines = +turbines; if (years.length) x.years = years; if (firms.length) x.firms = firms;
  return { x: Object.keys(x).length ? x : null, places: places.filter((p, i) => i === 0 || p.n * 2 >= places[0].n).slice(0, 2).map((p) => p.name) };
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function realUrl(u) {
  const id = new URL(u).pathname.split("/").pop();
  const page = await fetch(`https://news.google.com/rss/articles/${id}`, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(12000) }).then((r) => r.text());
  const sg = page.match(/data-n-a-sg="([^"]+)"/)?.[1], ts = page.match(/data-n-a-ts="([^"]+)"/)?.[1];
  if (!sg || !ts) return null;
  const req = [[["Fbv4je", JSON.stringify(["garturlreq", [["X", "X", ["X", "X"], null, null, 1, 1, "US:en", null, 1, null, null, null, null, null, 0, 1], "X", "X", 1, [1, 1, 1], 1, 1, null, 0, 0, null, 0], id, Number(ts), sg])]]];
  const out = await fetch("https://news.google.com/_/DotsSplashUi/data/batchexecute", {
    method: "POST", headers: { "content-type": "application/x-www-form-urlencoded;charset=UTF-8", "user-agent": UA },
    body: "f.req=" + encodeURIComponent(JSON.stringify(req)), signal: AbortSignal.timeout(12000),
  }).then((r) => r.text());
  const url = JSON.parse(JSON.parse(out.split("\n\n")[1])[0][2])[1];
  return /^https?:\/\//.test(url) && !url.includes("news.google.com") ? url : null;
}

const ENT = { amp: "&", quot: '"', apos: "'", lt: "<", gt: ">", nbsp: " ", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", ndash: "–", mdash: "—", hellip: "…", pound: "£", euro: "€" };
const decode = (s) => s.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&([a-z]+);/gi, (m, n) => ENT[n] ?? m);
async function page(url) {
  const res = await fetch(url, { headers: { "user-agent": UA, accept: "text/html" }, signal: AbortSignal.timeout(12000) });
  if (!res.ok || !/html/.test(res.headers.get("content-type") ?? "")) return {};
  const html = (await res.text()).slice(0, 900000), head = html.slice(0, 200000);
  const pick = (name, min = 50) => head.match(new RegExp(`<meta[^>]+(?:property|name)=["']${name}["'][^>]+content=["']([^"']{${min},})["']`, "i"))?.[1]
    ?? head.match(new RegExp(`<meta[^>]+content=["']([^"']{${min},})["'][^>]+(?:property|name)=["']${name}["']`, "i"))?.[1];
  const out = {};
  // The preview picture the publisher itself offers for links to this article.
  let img = pick("og:image(?::secure_url)?", 12) ?? pick("twitter:image(?::src)?", 12);
  if (img) {
    try { img = new URL(decode(img), url).href; } catch { img = null; }
    if (img && /^https:\/\//.test(img) && !/logo|favicon|default|placeholder|sprite|avatar/i.test(img) && img.length < 600) out.img = img;
  }
  const d = pick("og:description") ?? pick("description") ?? pick("twitter:description");
  if (d) {
    const text = decode(d).replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
    if (!(/cookies|subscribe|sign up|javascript|latest news|breaking news/i.test(text) && text.length < 140))
      out.desc = text.length > 420 ? text.slice(0, 419).replace(/\s+\S*$/, "") + "…" : text;
  }
  // The article body, read only to pick out figures and names; it is never stored or published.
  const body = (html.match(/<article[\s\S]*<\/article>/i)?.[0] ?? html).replace(/<(script|style|noscript|aside|nav|footer|form)[\s\S]*?<\/\1>/gi, " ");
  const paras = [...body.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)].map((m) => decode(m[1].replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim()).filter((t) => t.length > 60);
  if (paras.length >= 2) out.text = paras.join(" ").slice(0, 15000);
  return out;
}

export async function enrich(items) {
  const cutoff = Date.now() - 72 * 36e5;
  const isGN = (u) => u.includes("news.google.com");
  const todo = items.filter((it) => !it.hidden && Date.parse(it.date) > cutoff && (isGN(it.url) ? (it.rs ?? 0) < 2 : !it.im || !it.ft))
    .sort((a, b) => (b.score + (b.lang ? 40 : 0)) - (a.score + (a.lang ? 40 : 0))).slice(0, PER_RUN);
  let links = 0, briefs = 0, images = 0, read = 0;
  const work = async (it) => {
    try {
      if (isGN(it.url)) {
        it.rs = (it.rs ?? 0) + 1;
        const url = await realUrl(it.url);
        if (!url) return;
        it.url = url; links++;
      }
      it.im = 1; it.ft = 1;
      const pg = await page(it.url).catch(() => ({}));
      if (pg.text) {
        const r = readFacts(pg.text);
        if (r.x) { it.x = r.x; read++; }
        if (!(it.countries ?? []).length && r.places.length) { it.countries = r.places; if (!it.region || it.region === "Global") it.region = regionOf(r.places[0]) ?? it.region; }
      }
      if (pg.img) { it.img = pg.img; images++; }
      if (!it.brief && pg.desc) {
        const d = it.lang ? await translateText(pg.desc, it.lang).catch(() => null) : pg.desc;
        // A site-wide tagline says nothing about the story: the text must share a word with the headline.
        const words = (x) => new Set(x.toLowerCase().match(/[\p{L}\d]{5,}/gu) ?? []);
        const tw = words(it.title);
        if (d && d.toLowerCase() !== it.title.toLowerCase() && [...words(d)].some((w) => tw.has(w))) { it.brief = d; briefs++; }
      }
    } catch {}
  };
  for (let i = 0; i < todo.length; i += 4) { await Promise.all(todo.slice(i, i + 4).map((it) => Promise.race([work(it), sleep(25000)]))); await sleep(400); }
  // Gallery: the preview picture each other outlet offers for the same story.
  const more = items.filter((it) => !it.hidden && Date.parse(it.date) > cutoff && (it.sources ?? []).some((x) => x.i === undefined))
    .sort((a, b) => b.score - a.score).slice(0, 18);
  const extra = async (it) => {
    for (const x of it.sources.filter((y) => y.i === undefined).slice(0, 2)) {
      x.i = 0;
      try {
        if (isGN(x.u)) { const u = await realUrl(x.u); if (!u) continue; x.u = u; }
        const pg = await page(x.u).catch(() => ({}));
        if (pg.img && pg.img !== it.img) { x.i = pg.img; images++; }
      } catch {}
    }
  };
  for (let i = 0; i < more.length; i += 3) { await Promise.all(more.slice(i, i + 3).map((it) => Promise.race([extra(it), sleep(30000)]))); await sleep(400); }
  return { tried: todo.length, links, briefs, images, read };
}
