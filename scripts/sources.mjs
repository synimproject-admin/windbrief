// Where WindBrief looks for news. Edit freely: add a feed or a search and the next run picks it up.

const gn = (q, days = 2) =>
  `https://news.google.com/rss/search?q=${encodeURIComponent(`${q} when:${days}d`)}&hl=en-US&gl=US&ceid=US:en`;

// Google News searches: broad reach across the whole press, including paywalled trade titles.
export const SEARCHES = [
  ['"offshore wind"'],
  ['"floating wind" OR "floating offshore wind"'],
  ['"onshore wind" OR "wind farm" OR "wind project"'],
  ['"wind turbine" OR "wind turbines"'],
  ['"wind energy" OR "wind power" policy OR auction OR tender OR subsidy OR permitting OR moratorium'],
  ['Vestas OR "Siemens Gamesa" OR Nordex OR Goldwind OR Mingyang OR Enercon OR "GE Vernova wind" OR Suzlon'],
  ['Ørsted OR Orsted OR "RWE offshore" OR "Iberdrola wind" OR "Equinor wind" OR Vattenfall OR "Ocean Winds" OR "Copenhagen Infrastructure Partners"'],
  ['wind (China OR Japan OR Korea OR Taiwan OR Vietnam OR Philippines OR India) offshore OR turbine OR "wind farm"'],
  ['wind (Australia OR "New Zealand") "wind farm" OR "offshore wind"'],
  ['wind (Brazil OR Chile OR Colombia OR Mexico OR Argentina) "wind farm" OR "wind power" OR "offshore wind"'],
  ['wind ("South Africa" OR Egypt OR Morocco OR "Saudi Arabia" OR Turkey OR Kenya) "wind farm" OR "wind power"'],
  ['"renewable energy" policy OR legislation OR target OR subsidy OR "tax credit"'],
  ['renewables auction OR tender OR "contracts for difference" OR CfD OR "power purchase agreement"'],
  ['wind curtailment OR interconnector OR "grid connection" OR transmission "wind"'],
  ['"energy policy" OR "energy bill" OR "energy law" OR "energy strategy" renewables OR wind OR electricity'],
  ['"electricity market" reform OR design OR regulation'],
  ['"energy minister" OR "energy ministry" OR "energy department" wind OR renewables OR offshore'],
  ['"European Commission" OR "EU" energy wind OR renewables OR "net-zero industry" OR permitting'],
  ['"Inflation Reduction Act" OR "tax credit" OR "Treasury guidance" OR BOEM OR "Interior Department" wind OR renewables'],
  ['"national energy plan" OR "NECP" OR "renewable energy target" OR "offshore wind target" OR "wind target"'],
  ['"power grid" OR "electricity grid" OR "transmission line" OR interconnector OR "grid operator" OR "grid connection" OR "grid expansion"'],
  ['"transmission system operator" OR "grid investment" OR "grid congestion" OR curtailment OR "connection queue" OR "grid code"'],
  ['electrification OR "heat pumps" OR "electricity demand" OR "EV charging" OR "data centres" power OR "data centers" power grid'],
  ['"electrification" industry OR transport OR heating policy OR plan OR target'],
  ['"energy minister" OR "minister of energy" OR "energy secretary" appointed OR named OR resigns OR replaces OR reshuffle OR sworn'],
  ['"energy ministry" OR "ministry of energy" OR "department of energy" OR "energy regulator" restructure OR "new head" OR appoints OR merger OR reorganisation'],
  ['"energy law" OR "energy act" OR "electricity act" OR "energy bill" parliament OR passes OR approves OR decree OR amendment'],
  ["site:renews.biz", 3],
  ["site:offshorewind.biz", 3],
  ["site:rechargenews.com", 3],
  ["site:windpowermonthly.com", 3],
  ["site:4coffshore.com", 3],
  ["site:windeurope.org OR site:gwec.net", 7],
  ["site:renewablesnow.com wind", 3],
  ["site:energyvoice.com wind", 3],
  ["site:reuters.com wind OR renewables", 3],
  ["site:bloomberg.com \"wind\" energy", 3],
].map(([q, days]) => ({ kind: "search", name: q, url: gn(q, days) }));

// The same watch in the local press of the main wind markets. Headlines are translated to English.
const local = (q, hl, gl, ceid) => `https://news.google.com/rss/search?q=${encodeURIComponent(`${q} when:2d`)}&hl=${hl}&gl=${gl}&ceid=${ceid}`;
export const FOREIGN = [
  ["es", "es", "ES", "ES:es", ['"eólica marina" OR "parque eólico" OR aerogeneradores', '"energía eólica" subasta OR ley OR decreto OR gobierno']],
  ["es", "es-419", "MX", "MX:es-419", ['"energía eólica" OR "parque eólico"']],
  ["pt", "pt-BR", "BR", "BR:pt-419", ['"energia eólica" OR "parque eólico" OR "eólica offshore"', '"eólica" leilão OR lei OR governo']],
  ["fr", "fr", "FR", "FR:fr", ['"éolien en mer" OR "parc éolien" OR éoliennes', '"éolien" "appel d\'offres" OR loi OR gouvernement']],
  ["de", "de", "DE", "DE:de", ['Windpark OR "Offshore-Wind" OR Windenergie', 'Windkraft Ausschreibung OR Gesetz OR Bundesnetzagentur']],
  ["it", "it", "IT", "IT:it", ['"parco eolico" OR "eolico offshore" OR "energia eolica"']],
  ["nl", "nl", "NL", "NL:nl", ['windpark OR "wind op zee" OR windenergie']],
  ["da", "da", "DK", "DK:da", ['havvind OR vindmøllepark OR vindenergi']],
  ["sv", "sv", "SE", "SE:sv", ['vindkraft OR vindkraftpark OR "havsbaserad vindkraft"']],
  ["no", "no", "NO", "NO:no", ['havvind OR vindkraft OR vindpark']],
  ["pl", "pl", "PL", "PL:pl", ['"farma wiatrowa" OR "morska energetyka wiatrowa" OR "energetyka wiatrowa"']],
  ["tr", "tr", "TR", "TR:tr", ['"rüzgar enerjisi" OR "rüzgar santrali"']],
  ["ja", "ja", "JP", "JP:ja", ['洋上風力 OR 風力発電']],
  ["ko", "ko", "KR", "KR:ko", ['해상풍력 OR 풍력발전']],
  ["zh-TW", "zh-TW", "TW", "TW:zh-Hant", ['離岸風電 OR 風力發電']],
  ["zh-CN", "zh-CN", "CN", "CN:zh-Hans", ['海上风电 OR 风电项目 OR 风力发电']],
  ["vi", "vi", "VN", "VN:vi", ['"điện gió" OR "điện gió ngoài khơi"']],
].flatMap(([lang, hl, gl, ceid, qs]) => qs.map((q) => ({ kind: "search", name: `${gl}: ${q}`, url: local(q, hl, gl, ceid), lang, focus: "wind" })));

// Direct feeds. `focus: "wind"` means every item is on topic; "broad" feeds get filtered by relevance.
export const FEEDS = [
  { name: "Electrek", url: "https://electrek.co/guides/wind-power/feed/", focus: "wind" },
  { name: "CleanTechnica", url: "https://cleantechnica.com/tag/wind-energy/feed/", focus: "wind" },
  { name: "WindEurope", url: "https://windeurope.org/feed/", focus: "wind" },
  { name: "REVE", url: "https://www.evwind.es/feed", focus: "wind" },
  { name: "Windpower NL", url: "https://www.windpowernl.com/feed/", focus: "wind" },
  { name: "Windpower Engineering", url: "https://www.windpowerengineering.com/feed/", focus: "wind" },
  { name: "RenewEconomy", url: "https://reneweconomy.com.au/feed/", focus: "broad" },
  { name: "Power Technology", url: "https://www.power-technology.com/feed/", focus: "broad" },
  { name: "Energy Monitor", url: "https://www.energymonitor.ai/feed/", focus: "broad" },
  { name: "Utility Dive", url: "https://www.utilitydive.com/feeds/news/", focus: "broad" },
  { name: "Canary Media", url: "https://www.canarymedia.com/rss.rss", focus: "broad" },
  { name: "ET EnergyWorld", url: "https://energy.economictimes.indiatimes.com/rss/renewable", focus: "broad" },
  { name: "Carbon Brief", url: "https://www.carbonbrief.org/feed/", focus: "broad" },
  { name: "Eco-Business", url: "https://www.eco-business.com/feeds/news/", focus: "broad" },
  { name: "pv magazine", url: "https://www.pv-magazine.com/feed/", focus: "broad" },
].map((f) => ({ kind: "feed", ...f }));

// Specialist and wire sources get a small ranking boost.
export const TIER1 = /^(reNEWS|renews\.biz|Offshore Wind|offshoreWIND\.biz|Recharge|Recharge News|Windpower Monthly|4C Offshore|WindEurope|Reuters|Bloomberg|Bloomberg\.com|Financial Times|S&P Global|Wood Mackenzie|GWEC|Global Wind Energy Council|Renewables Now|Energy Voice|Canary Media|Utility Dive|RenewEconomy|Carbon Brief|The Guardian|AP News|Associated Press|WSJ|The Wall Street Journal)/i;

// Aggregators and promo wires that add noise rather than news.
export const BLOCKED = /^(MSN|Yahoo|Yahoo Finance|AOL|openPR|EIN Presswire|GlobeNewswire|PR Newswire|Business Wire|MarketBeat|Simply Wall St|Investing\.com|TipRanks|The Motley Fool|Seeking Alpha|Zacks|Benzinga|StockTitan|Stock Titan|IndexBox|Market Research|Fortune Business Insights|TradingView|Insider Monkey|ACCESS Newswire|newswire\.ca|Barchart)/i;
