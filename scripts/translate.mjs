// Headlines from non-English press are translated to English with Google's free translator, one
// language at a time, and remembered so each headline is translated once.
const UA = "Mozilla/5.0 (compatible; WindBriefBot/1.0; news reader)";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function translateText(text, lang) {
  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(lang)}&tl=en&dt=t&q=${encodeURIComponent(text)}`;
  const res = await fetch(url, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const j = await res.json();
  return (j[0] ?? []).map((s) => s[0] ?? "").join("");
}

export async function translateTitles(arts, meta, cap = 500) {
  meta.tr ??= {};
  const byLang = new Map();
  for (const a of arts) {
    const k = `${a.lang}|${a.title}`;
    if (k in meta.tr) continue;
    if (!byLang.has(a.lang)) byLang.set(a.lang, new Set());
    byLang.get(a.lang).add(a.title);
  }
  let done = 0, failed = 0;
  for (const [lang, set] of byLang) {
    const titles = [...set];
    for (let i = 0; i < titles.length && done < cap; ) {
      const chunk = [];
      let len = 0;
      while (i < titles.length && chunk.length < 20 && len + titles[i].length < 1500) { chunk.push(titles[i]); len += titles[i].length + 1; i++; }
      if (!chunk.length) { i++; continue; }
      try {
        let out = (await translateText(chunk.join("\n"), lang)).split("\n").map((s) => s.trim());
        if (out.length !== chunk.length) { out = []; for (const t of chunk) { out.push((await translateText(t, lang)).trim()); await sleep(150); } }
        chunk.forEach((t, n) => { if (out[n]) { meta.tr[`${lang}|${t}`] = out[n]; done++; } });
      } catch { failed += chunk.length; }
      await sleep(300);
    }
  }
  for (const a of arts) {
    const en = meta.tr[`${a.lang}|${a.title}`];
    if (en) { a.orig = a.title; a.title = en; a.tr = 1; }
  }
  const keys = Object.keys(meta.tr);
  if (keys.length > 6000) for (const k of keys.slice(0, keys.length - 6000)) delete meta.tr[k];
  return { done, failed };
}
