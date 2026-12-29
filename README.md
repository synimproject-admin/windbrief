# WindBrief

A daily wind-energy news briefing: the most important stories of the last 24 hours, ranked, with
filters by market, topic, region, country, company and source. Installable as an app.

- `scripts/update.mjs` gathers news from the feeds and searches in `scripts/sources.mjs`, groups
  repeated coverage of the same story, tags it and writes `docs/data/news.json`.
- `scripts/ai.mjs` and `scripts/facts.mjs` add ranking, one-line briefs and project fact sheets
  when the `ANTHROPIC_API_KEY` repository secret is set. Without it, keyword tagging is used.
- `.github/workflows/update.yml` runs the update twice an hour and publishes `docs/` to GitHub Pages.
  The live site carries the state between runs; git keeps one backup a day.

Optional repository variables: `WINDBRIEF_MODEL` (default `claude-haiku-5-5`) and
`WINDBRIEF_FACTS_PER_DAY` (default `10`).

Run locally: `npm ci && node scripts/update.mjs`, then serve `docs/`.
