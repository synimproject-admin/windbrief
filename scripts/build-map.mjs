// One-off: turns Natural Earth country shapes into a small SVG path file for the detail map.
// Run after `npm i -D world-atlas topojson-client`: node scripts/build-map.mjs
import { readFile, writeFile } from "node:fs/promises";
import { feature } from "topojson-client";

const topo = JSON.parse(await readFile(new URL("../node_modules/world-atlas/countries-110m.json", import.meta.url), "utf8"));
const W = 1000, H = 500;
const px = ([lon, lat]) => [((lon + 180) / 360) * W, ((90 - lat) / 180) * H];
const RENAME = { "United States of America": "United States", "Dem. Rep. Congo": "DR Congo", "Dominican Rep.": "Dominican Republic", "Czechia": "Czech Republic", "Bosnia and Herz.": "Bosnia and Herzegovina", "Macedonia": "North Macedonia" };

const out = {};
for (const f of feature(topo, topo.objects.countries).features) {
  const name = RENAME[f.properties.name] ?? f.properties.name;
  if (name === "Antarctica") continue;
  const polys = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
  let d = "", best = null;
  for (const poly of polys) {
    const ring = poly[0].map(px);
    // Skip rings that wrap the antimeridian badly (tiny slivers of Russia/Fiji).
    const xs = ring.map((p) => p[0]), ys = ring.map((p) => p[1]);
    const box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    if (box[2] - box[0] > W * 0.6) continue;
    const area = (box[2] - box[0]) * (box[3] - box[1]);
    if (!best || area > best.area) best = { area, c: [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2] };
    d += "M" + ring.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join("L") + "Z";
  }
  if (d && best) out[name] = { d, c: best.c.map((v) => +v.toFixed(1)) };
}
await writeFile(new URL("../docs/world.json", import.meta.url), JSON.stringify(out));
console.log(Object.keys(out).length, "countries");
