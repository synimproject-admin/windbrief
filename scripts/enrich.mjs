// Free enrichment: turns Google News redirect links into the publisher's own link and, where the
// publisher allows it, picks up the short description the publisher wrote for link previews.
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";
const PER_RUN = 60;
import { translateText } from "./translate.mjs";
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
async function description(url) {
  const res = await fetch(url, { headers: { "user-agent": UA, accept: "text/html" }, signal: AbortSignal.timeout(12000) });
  if (!res.ok || !/html/.test(res.headers.get("content-type") ?? "")) return null;
  const head = (await res.text()).slice(0, 200000);
  const pick = (name) => head.match(new RegExp(`<meta[^>]+(?:property|name)=["']${name}["'][^>]+content=["']([^"']{50,})["']`, "i"))?.[1]
    ?? head.match(new RegExp(`<meta[^>]+content=["']([^"']{50,})["'][^>]+(?:property|name)=["']${name}["']`, "i"))?.[1];
  const d = pick("og:description") ?? pick("description") ?? pick("twitter:description");
  if (!d) return null;
  const text = decode(d).replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
  if (/cookies|subscribe|sign up|javascript|latest news|breaking news/i.test(text) && text.length < 140) return null;
  return text.length > 420 ? text.slice(0, 419).replace(/\s+\S*$/, "") + "…" : text;
}

export async function enrich(items) {
  const cutoff = Date.now() - 72 * 36e5;
  const todo = items.filter((it) => !it.hidden && (it.rs ?? 0) < 2 && it.url.includes("news.google.com") && Date.parse(it.date) > cutoff)
    .sort((a, b) => (b.score + (b.lang ? 40 : 0)) - (a.score + (a.lang ? 40 : 0))).slice(0, PER_RUN);
  let links = 0, briefs = 0;
  const work = async (it) => {
    it.rs = (it.rs ?? 0) + 1;
    try {
      const url = await realUrl(it.url);
      if (!url) return;
      it.url = url; links++;
      if (!it.brief) {
        let d = await description(url).catch(() => null);
        if (d && it.lang) d = await translateText(d, it.lang).catch(() => null);
        if (d && d.toLowerCase() !== it.title.toLowerCase()) { it.brief = d; briefs++; }
      }
    } catch {}
  };
  for (let i = 0; i < todo.length; i += 3) { await Promise.all(todo.slice(i, i + 3).map(work)); await sleep(500); }
  return { tried: todo.length, links, briefs };
}
