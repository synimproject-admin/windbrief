// Meaning of each headline as a vector, from a small open model that runs on the build machine
// itself: free, no key, nothing sent to any service. If it cannot load, grouping falls back to words.
export async function embedTitles(items) {
  try {
    const { pipeline } = await import("@huggingface/transformers");
    const extract = await pipeline("feature-extraction", "Xenova/all-MiniLM-L6-v2");
    for (let i = 0; i < items.length; i += 64) {
      const part = items.slice(i, i + 64);
      const out = (await extract(part.map((it) => it.title), { pooling: "mean", normalize: true })).tolist();
      part.forEach((it, j) => (it._v = out[j]));
    }
    return true;
  } catch (e) {
    console.warn(`! headline model unavailable (${String(e.message).slice(0, 80)}); grouping by words only.`);
    return false;
  }
}
export const cosine = (a, b) => { if (!a || !b) return null; let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
