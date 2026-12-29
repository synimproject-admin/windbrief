// Auction and tender ledger: one line per round found in the news, kept for months so that the
// "Auctions" tab works as a calendar. Everything is read from headlines and summaries, nothing invented.
const AUCTION = /\b(auctions?|tenders?|bid(s|ding|ders?)?|CfDs?|contracts? for difference|allocation round|leas(e|ing) (round|sale)|seabed (round|leasing)|solicitation|RFPs?|request for proposals|call for (bids|tenders|proposals)|procurement round|FER ?X|FDRE|capacity market)\b/i;
const NOISE = /– EQ$|\bEQ$|roof ?top|\bkWp\b|canopy|metering|cleaning|\bAMC\b|tender (magazine|news|bulletin)|\bEoI\b|land aggregation|turnkey|EPC (tender|package)|transformers?|industry awards|awards? (ceremony|coronation)|energy awards|stock|share price|gas market/i;
const STAGES = [
  ["Halted", /\b(suspend(s|ed)?|cancel(s|led|ed)?|postpon(es|ed)|delay(s|ed)?|scrap(s|ped)?|halt(s|ed)?|annul(s|led)?|withdraw(s|n)?|fail(s|ed)|no bids|undersubscribed|miss)\b/i],
  ["Result", /\b(awards?|awarded|wins?|won|winners?|winning bid|results?|secur(es|ed)|bags?|selected|allocat(es|ed)|rejects?|clears?|cleared|oversubscribed|lowest (bid|tariff)s?|preferred bidders?|assigned)\b/i],
  ["Open", /\b(launch(es|ed)?|opens?|opened|floats?|floated|invites?|issues?|issued|publish(es|ed)|kicks? off|call(s)? for|seeks?|introduc(es|ed)|submission|deadline|bids? due|starts?)\b/i],
  ["Planned", /\b(plans?|planned|to (hold|launch|open|auction|tender)|prepar(es|ing)|will|schedule[ds]?|timetable|next year|upcoming|considers?|proposes?|draft|20(27|28|29|30) (auction|tender|round))\b/i],
  ["Rules", /\b(overhauls?|reform(s|ed)?|rules?|price caps?|ceiling price|design|criteria|framework|guidelines|regulation|decree)\b/i],
];
const CUR = "(?:€|EUR|US\\$|\\$|USD|£|GBP|₹|Rs\\.?|INR|R\\$|BRL|CNY|RMB|yuan|¥|JPY|yen|KRW|won|PLN|zł|TRY|ct|cents?)";
const UNIT = "(?:MWh|kWh|megawatt[- ]hours?|kilowatt[- ]hours?)";
const PRICE = [
  new RegExp(`(${CUR})\\s?(\\d+(?:[.,]\\d+)?)\\s?(?:/|per|a)\\s?(${UNIT})`, "i"),
  new RegExp(`(\\d+(?:[.,]\\d+)?)\\s?(${CUR})\\s?(?:/|per|a)\\s?(${UNIT})`, "i"),
];
const short = (u) => (/kilo|kwh/i.test(u) ? "kWh" : "MWh");

export function auctionOf(it) {
  const text = `${it.title}. ${it.brief ?? ""}`;
  if (it.topic !== "Auctions & tenders" && !AUCTION.test(it.title)) return null;
  if (!AUCTION.test(text) || NOISE.test(it.title)) return null;
  let mw = null;
  // The size in the headline is the round's own; a summary often adds unrelated totals.
  for (const src of [it.title, it.brief ?? ""]) {
    for (const m of src.replace(/,(\d{3})/g, "$1").matchAll(/(\d+(?:\.\d+)?)\s*-?\s*(GW|MW)\b(?!h)/gi)) {
      const v = parseFloat(m[1]) * (m[2].toUpperCase() === "GW" ? 1000 : 1);
      if (!mw || v > mw) mw = v;
    }
    if (mw) break;
  }
  if (mw !== null && mw < 20) return null;
  let price = null;
  for (const [k, re] of PRICE.entries()) {
    const m = text.match(re);
    if (m) { price = k === 0 ? `${m[1]}${/[A-Za-z]$/.test(m[1]) ? " " : ""}${m[2]}/${short(m[3])}` : `${m[1]} ${m[2]}/${short(m[3])}`; break; }
  }
  const stage = (STAGES.find(([, re]) => re.test(it.title)) ?? STAGES.find(([, re]) => re.test(text)) ?? ["News"])[0];
  return {
    id: it.id, title: it.title, url: it.url, source: it.srcEn || it.source, date: it.date,
    countries: (it.countries ?? []).slice(0, 2), region: it.region, tech: it.segment, stage,
    ...(mw ? { mw: Math.round(mw) } : {}), ...(price ? { price } : {}), ...((it.n ?? 1) > 1 ? { n: it.n } : {}),
  };
}

export function updateLedger(ledger, items, now, keepDays = 150) {
  for (const it of items) {
    if (it.hidden) { delete ledger[it.id]; continue; }
    const a = auctionOf(it);
    if (a) ledger[it.id] = a; else delete ledger[it.id];
  }
  for (const [id, a] of Object.entries(ledger)) if (Date.parse(a.date) < now - keepDays * 864e5) delete ledger[id];
  return Object.values(ledger).sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
}
