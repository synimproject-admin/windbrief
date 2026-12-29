// Shared vocabulary for WindBrief: segments, topics, regions, countries, companies.

export const SEGMENTS = [
  "Offshore wind", "Floating wind", "Onshore wind", "Wind (general)",
  "Solar", "Storage", "Hydrogen", "Grid", "Renewables (general)",
];

export const TOPICS = [
  "Policy & regulation", "Auctions & tenders", "Projects & construction",
  "Finance & deals", "Corporate & earnings", "Technology & turbines",
  "Supply chain & manufacturing", "Grid & markets", "Legal & permitting",
  "Environment & community", "Research & data", "Other",
];

export const REGIONS = [
  "Europe", "Asia-Pacific", "North America", "Latin America",
  "Middle East & Africa", "Global",
];

// country -> [region, ...extra match patterns]
const C = (region, ...alts) => ({ region, alts });
export const COUNTRIES = {
  "United Kingdom": C("Europe", "UK", "U\\.K\\.", "Britain", "British", "Scotland", "Scottish", "England", "Wales", "Welsh", "North Sea", "Crown Estate", "Ofgem"),
  "Germany": C("Europe", "German", "Bundesnetzagentur", "Baltic Sea"),
  "Denmark": C("Europe", "Danish"),
  "Netherlands": C("Europe", "Dutch"),
  "Norway": C("Europe", "Norwegian"),
  "Sweden": C("Europe", "Swedish"),
  "Finland": C("Europe", "Finnish"),
  "France": C("Europe", "French"),
  "Spain": C("Europe", "Spanish"),
  "Portugal": C("Europe", "Portuguese"),
  "Italy": C("Europe", "Italian"),
  "Ireland": C("Europe", "Irish"),
  "Belgium": C("Europe", "Belgian"),
  "Poland": C("Europe", "Polish"),
  "Greece": C("Europe", "Greek"),
  "Romania": C("Europe", "Romanian"),
  "Estonia": C("Europe", "Estonian"),
  "Latvia": C("Europe", "Latvian"),
  "Lithuania": C("Europe", "Lithuanian"),
  "Ukraine": C("Europe", "Ukrainian"),
  "Austria": C("Europe", "Austrian"),
  "Croatia": C("Europe", "Croatian"),
  "Bulgaria": C("Europe", "Bulgarian"),
  "Serbia": C("Europe", "Serbian"),
  "Turkey": C("Europe", "Türkiye", "Turkish"),
  "European Union": C("Europe", "EU", "European Commission", "Brussels", "Europe", "European"),
  "China": C("Asia-Pacific", "Chinese", "Beijing"),
  "Japan": C("Asia-Pacific", "Japanese", "Tokyo"),
  "South Korea": C("Asia-Pacific", "Korea", "Korean", "Seoul"),
  "Taiwan": C("Asia-Pacific", "Taiwanese"),
  "Vietnam": C("Asia-Pacific", "Vietnamese"),
  "Philippines": C("Asia-Pacific", "Philippine", "Filipino"),
  "India": C("Asia-Pacific", "Indian", "Gujarat", "Tamil Nadu", "SECI"),
  "Indonesia": C("Asia-Pacific", "Indonesian"),
  "Thailand": C("Asia-Pacific", "Thai"),
  "Malaysia": C("Asia-Pacific", "Malaysian"),
  "Singapore": C("Asia-Pacific"),
  "Kazakhstan": C("Asia-Pacific"),
  "Uzbekistan": C("Asia-Pacific"),
  "Pakistan": C("Asia-Pacific"),
  "Bangladesh": C("Asia-Pacific"),
  "Sri Lanka": C("Asia-Pacific"),
  "Australia": C("Asia-Pacific", "Australian", "Victoria", "New South Wales", "NSW", "Queensland", "Tasmania", "Gippsland"),
  "New Zealand": C("Asia-Pacific"),
  "United States": C("North America", "US", "U\\.S\\.", "USA", "America", "American", "Trump", "White House", "BOEM", "Interior Department", "Congress", "Texas", "California", "New York", "New Jersey", "Massachusetts", "Virginia", "Maine", "Rhode Island", "Maryland", "Iowa", "Oklahoma", "Wyoming"),
  "Canada": C("North America", "Canadian", "Nova Scotia", "Alberta", "Ontario", "Quebec", "Newfoundland"),
  "Mexico": C("Latin America", "Mexican"),
  "Brazil": C("Latin America", "Brazilian"),
  "Chile": C("Latin America", "Chilean"),
  "Colombia": C("Latin America", "Colombian"),
  "Argentina": C("Latin America", "Argentine", "Argentinian"),
  "Uruguay": C("Latin America"),
  "Peru": C("Latin America", "Peruvian"),
  "South Africa": C("Middle East & Africa", "South African", "Eskom"),
  "Egypt": C("Middle East & Africa", "Egyptian"),
  "Morocco": C("Middle East & Africa", "Moroccan"),
  "Kenya": C("Middle East & Africa", "Kenyan"),
  "Saudi Arabia": C("Middle East & Africa", "Saudi"),
  "United Arab Emirates": C("Middle East & Africa", "UAE", "Abu Dhabi", "Dubai"),
  "Oman": C("Middle East & Africa", "Omani"),
  "Jordan": C("Middle East & Africa"),
  "Namibia": C("Middle East & Africa"),
  "Ethiopia": C("Middle East & Africa"),
};

// More of the world, so that almost no story is left without a country.
const MORE = {
  "Europe": ["Switzerland", "Czech Republic|Czechia|Czech", "Hungary|Hungarian", "Slovakia|Slovak", "Slovenia", "Albania", "North Macedonia", "Montenegro", "Bosnia and Herzegovina|Bosnia", "Kosovo", "Moldova", "Iceland", "Luxembourg", "Cyprus", "Malta", "Armenia|Armenian", "Azerbaijan|Azerbaijani|Baku", "Russia|Russian|Moscow", "Belarus"],
  "Asia-Pacific": ["Mongolia", "Kyrgyzstan|Kyrgyz|Karakol", "Tajikistan", "Nepal", "Bhutan", "Myanmar", "Cambodia", "Laos", "Papua New Guinea", "Fiji"],
  "Latin America": ["Ecuador", "Bolivia", "Paraguay", "Venezuela", "Costa Rica", "Panama", "Guatemala", "Honduras", "Dominican Republic", "Cuba|Cuban", "Jamaica", "Curaçao|Curacao", "Puerto Rico"],
  "Middle East & Africa": ["Nigeria|Nigerian|Nasarawa|Lagos|Abuja|TCN|NISO|LCCI", "Ghana|Ghanaian|Kassena-Nankana", "Tanzania", "Uganda", "Mozambique", "Zambia", "Zimbabwe", "Angola", "Senegal", "Ivory Coast|Côte d'Ivoire", "Cameroon", "Tunisia", "Algeria", "Libya", "Mauritania", "Israel|Israeli", "Iraq|Iraqi", "Iran|Iranian|Tehran", "Qatar", "Kuwait", "Bahrain", "Lebanon", "South Sudan", "Rwanda", "Botswana", "Madagascar"],
};
for (const [region, list] of Object.entries(MORE)) for (const row of list) { const [name, ...alts] = row.split("|"); COUNTRIES[name] ??= C(region, ...alts); }
// Regions, cities, agencies and currencies that give the country away when it is not named.
const HINTS = {
  "India": ["Indian", "Mercomindia", "ET Government", "Uttar Pradesh", "Odisha", "Maharashtra", "Karnataka", "Gujarat", "Tamil Nadu", "Rajasthan", "Andhra Pradesh", "Telangana", "Kerala", "Madhya Pradesh", "Chandigarh", "Jammu", "Ladakh", "Bihar", "Assam", "Haryana", "Port Blair", "Delhi", "Mumbai", "crore", "Suzlon", "Inox", "₹", "CERC", "MERC", "MNRE", "NTPC"],
  "Vietnam": ["Vietnamese", "Dien Bien", "Dong Nai", "Lang Son", "Quang Ninh", "Dak Lak", "Ca Mau", "Hanoi", "Ho Chi Minh", "VND", "EVN"],
  "United States": ["American", "Texas", "California", "Arkansas", "Illinois", "New York", "New Jersey", "Massachusetts", "Virginia", "Florida", "Ohio", "Pennsylvania", "Michigan", "Iowa", "Oklahoma", "Kansas", "Colorado", "Arizona", "Nevada", "Oregon", "Wyoming", "Montana", "Minnesota", "Wisconsin", "Indiana", "Louisiana", "Alabama", "Maine", "Maryland", "Hawaii", "Alaska", "Wall Street", "White House", "Detroit", "Washington", "Trump", "PJM", "FERC", "ERCOT", "CAISO"],
  "Australia": ["Australian", "Queensland", "New South Wales", "Tasmania", "Western Australia", "South Australia", "AEMO", "ASX"],
  "Spain": ["Spanish", "Burgos", "Pontevedra", "Xunta", "Galicia", "Vitoria", "Gipuzkoa", "Navarra", "Navarre", "Navarroa", "Ceuta", "Endesa", "Andalusia", "Catalonia", "Aragon", "Basque", "Asturias", "Castilla"],
  "United Kingdom": ["Leith", "Shetland", "Moray", "Rosebank", "Orkney", "Aberdeen", "Humber", "Teesside", "Cornwall", "£"],
  "China": ["Chinese", "Zhejiang", "Shandong", "Fujian", "Guangdong", "Jiangsu", "Hainan", "Xinjiang", "Hong Kong", "yuan", "RMB"],
  "Brazil": ["Brazilian", "Bahia", "Suape", "Petrobras", "Ceará", "Pernambuco", "CadÚnico"],
  "Mexico": ["Mexican", "CFE"],
  "Philippines": ["Philippine", "Filipino", "Capiz", "Luzon", "Visayas", "Mindanao", "Aboitiz", "PetroWind", "TransCo", "PNOC", "Manila", "Bilyonaryo"],
  "United Arab Emirates": ["Masdar", "DEWA"],
  "Japan": ["Japanese", "Ibaraki", "Hokkaido", "Akita", "Tokyo"],
  "South Korea": ["Korean", "SK hynix", "Jeonnam", "Jeonbuk", "Jeollabuk", "Jeollanam", "Jeolla", "Chungcheong", "Gunsan", "Mokpo", "Sinan", "Busan", "Incheon", "Jeju", "Ulsan", "KEPCO", "KRW"],
  "Chile": ["Chilean", "Biobío", "Biobio", "Antofagasta", "Atacama", "Magallanes"],
  "France": ["Charente", "Bretagne", "Brittany", "Normandy", "Occitanie"],
  "Turkey": ["YEKA"], "Egypt": ["Suez", "Zafarana"], "Denmark": ["Energinet"], "Belgium": ["Elia"],
  "Malaysia": ["Malaysian", "Sarawak", "Sabah"],
  "Colombia": ["Colombian", "Barranquilla", "Magdalena", "La Guajira"],
  "Norway": ["Eidsiva"], "South Africa": ["South African", "Eskom", "City Power"], "Greece": ["Greek", "Metlen"],
  "Ireland": ["Irish", "ElectroRoute", "EirGrid"], "Argentina": ["Argentine", "Buenos Aires", "Patagonia", "Chubut", "YPF", "Neuquén", "Puerto Madryn"],
  "Netherlands": ["South Holland", "TenneT"], "Taiwan": ["Taiwanese", "Taipower"], "Indonesia": ["Indonesian"], "Poland": ["Polish"],
  "Canada": ["Canadian", "Alberta", "Ontario", "Quebec", "Nova Scotia"], "Germany": ["Bavaria"],
};
for (const [name, alts] of Object.entries(HINTS)) if (COUNTRIES[name]) COUNTRIES[name].alts.push(...alts.filter((a) => !COUNTRIES[name].alts.includes(a)));

// Short all-caps aliases must match case-sensitively to avoid "us" / "eu" noise.
const CASE_SENSITIVE = new Set(["UK", "US", "USA", "EU", "UAE", "NSW", "SECI", "BOEM", "CERC", "MERC", "MNRE", "NTPC", "VND", "EVN", "PJM", "FERC", "ERCOT", "CAISO", "AEMO", "ASX", "RMB", "CFE", "PNOC", "DEWA", "KRW", "TCN", "NISO", "LCCI", "Trump", "Inox", "Maine"]);

const esc = (s) => s.replace(/[.*+?^${}()|[\]]/g, "\\$&");
export const COUNTRY_MATCHERS = Object.entries(COUNTRIES).map(([name, { region, alts }]) => {
  const ci = [name, ...alts.filter((a) => !CASE_SENSITIVE.has(a) && !a.includes("\\"))].map(esc);
  const cs = alts.filter((a) => CASE_SENSITIVE.has(a) || a.includes("\\"));
  return {
    name, region,
    ci: new RegExp(`(?<![\\p{L}])(?:${ci.join("|")})(?![\\p{L}])`, "iu"),
    cs: cs.length ? new RegExp(`(?<![\\p{L}.])(?:${cs.join("|")})(?![\\p{L}])`, "u") : null,
  };
});

// canonical company -> match patterns (case-insensitive unless flagged)
export const COMPANIES = {
  "Ørsted": ["Ørsted", "Orsted"],
  "Vestas": ["Vestas"],
  "Siemens Gamesa": ["Siemens Gamesa", "Siemens Energy"],
  "GE Vernova": ["GE Vernova", "GE Renewable"],
  "Nordex": ["Nordex"],
  "Enercon": ["Enercon"],
  "Goldwind": ["Goldwind"],
  "Mingyang": ["Mingyang", "Ming Yang"],
  "Envision": ["Envision Energy", "Envision"],
  "Dongfang Electric": ["Dongfang"],
  "Suzlon": ["Suzlon"],
  "Inox Wind": ["Inox Wind"],
  "RWE": ["RWE"],
  "Iberdrola": ["Iberdrola", "ScottishPower", "Avangrid"],
  "Equinor": ["Equinor"],
  "Vattenfall": ["Vattenfall"],
  "EnBW": ["EnBW"],
  "SSE": ["SSE Renewables", "SSE plc", "SSE"],
  "EDF": ["EDF Renewables", "EDF power solutions", "EDF"],
  "EDP Renewables": ["EDP Renewables", "EDPR", "Ocean Winds"],
  "Engie": ["Engie"],
  "TotalEnergies": ["TotalEnergies"],
  "BP": ["BP", "Jera Nex bp", "JERA Nex"],
  "Shell": ["Shell"],
  "Copenhagen Infrastructure Partners": ["Copenhagen Infrastructure Partners", "Copenhagen Offshore Partners", "CIP"],
  "Dominion Energy": ["Dominion Energy", "Dominion"],
  "NextEra": ["NextEra"],
  "Invenergy": ["Invenergy"],
  "Orsted/Eversource": ["Eversource"],
  "Statkraft": ["Statkraft"],
  "Enel": ["Enel Green Power", "Enel"],
  "Acciona": ["Acciona"],
  "Naturgy": ["Naturgy"],
  "Repsol": ["Repsol"],
  "Corio Generation": ["Corio"],
  "BlueFloat Energy": ["BlueFloat"],
  "Northland Power": ["Northland Power"],
  "Brookfield": ["Brookfield"],
  "Adani Green": ["Adani"],
  "ReNew": ["ReNew Energy", "ReNew Power"],
  "Tata Power": ["Tata Power"],
  "JERA": ["JERA"],
  "Mitsubishi": ["Mitsubishi"],
  "Sumitomo": ["Sumitomo"],
  "Marubeni": ["Marubeni"],
  "China Three Gorges": ["Three Gorges", "CTG"],
  "SPIC": ["SPIC"],
  "Masdar": ["Masdar"],
  "ACWA Power": ["ACWA"],
  "TenneT": ["TenneT"],
  "National Grid": ["National Grid"],
  "Cadeler": ["Cadeler"],
  "DEME": ["DEME"],
  "Jan De Nul": ["Jan De Nul"],
  "Van Oord": ["Van Oord"],
  "Boskalis": ["Boskalis"],
  "Prysmian": ["Prysmian"],
  "Nexans": ["Nexans"],
  "NKT": ["NKT"],
  "Sif": ["Sif"],
  "LM Wind Power": ["LM Wind"],
  "TPI Composites": ["TPI Composites"],
  "Hitachi Energy": ["Hitachi Energy"],
  "Aker Solutions": ["Aker"],
  "Fred. Olsen": ["Fred\\. Olsen", "Fred Olsen"],
  "Macquarie": ["Macquarie", "Green Investment Group"],
  "BlackRock": ["BlackRock"],
  "Octopus Energy": ["Octopus Energy"],
  "Neoen": ["Neoen"],
  "AGL": ["AGL"],
  "Origin Energy": ["Origin Energy"],
  "Squadron Energy": ["Squadron Energy"],
  "Pattern Energy": ["Pattern Energy"],
  "Vineyard Wind": ["Vineyard Wind"],
};
const CS_COMPANIES = new Set(["RWE", "SSE", "EDF", "BP", "CIP", "CTG", "SPIC", "NKT", "Sif", "AGL", "DEME", "Shell", "Enel", "JERA", "EDPR", "ACWA"]);
export const COMPANY_MATCHERS = Object.entries(COMPANIES).map(([name, pats]) => ({
  name,
  res: pats.map((p) => new RegExp(`(?<![\\p{L}])${p.includes("\\") ? p : esc(p)}(?![\\p{L}])`, CS_COMPANIES.has(p) ? "u" : "iu")),
}));

export const regionOf = (country) => COUNTRIES[country]?.region ?? null;
