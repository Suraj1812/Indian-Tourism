const rules = [
  {
    category: "Spiritual",
    pattern:
      /temple|mandir|mosque|masjid|church|cathedral|monastery|shrine|gurdwara|dargah|aarti|pilgrimage|religious/i,
  },
  {
    category: "Heritage",
    pattern:
      /fort|palace|mahal|monument|memorial|tomb|museum|archaeological|heritage|ruins|cave|gate|stupa|historic/i,
  },
  {
    category: "Beach",
    pattern: /beach|coast|sea|island|lagoon|bay|harbour|harbor/i,
  },
  {
    category: "Wildlife",
    pattern: /wildlife|sanctuary|national park|tiger|bird|reserve|zoo|forest/i,
  },
  {
    category: "Adventure",
    pattern: /mountain|trek|pass|lake|glacier|valley|peak|himalaya|hill|climb|ski/i,
  },
  {
    category: "Nature",
    pattern: /waterfall|river|garden|park|desert|salt marsh|backwater|dam|wetland|spring|landscape/i,
  },
  {
    category: "Food",
    pattern: /market|bazaar|restaurant|food|cuisine|street/i,
  },
  {
    category: "Culture",
    pattern: /festival|craft|dance|music|theatre|theater|art|library|gallery/i,
  },
  {
    category: "City",
    pattern: /city|town|village|district|state|municipality/i,
  },
];

export const classifyCategory = (...parts) => {
  const haystack = parts.filter(Boolean).join(" ");
  return rules.find((rule) => rule.pattern.test(haystack))?.category || "Place";
};

export const estimateTripDays = (category) =>
  ({
    Heritage: 2,
    Nature: 3,
    Spiritual: 2,
    Beach: 4,
    Adventure: 4,
    City: 2,
    Wildlife: 3,
    Culture: 2,
    Food: 1,
    Place: 2,
  })[category] || 2;

export const estimateBudget = (category, score = 50) => {
  const base =
    {
      Heritage: 14000,
      Nature: 18000,
      Spiritual: 12000,
      Beach: 24000,
      Adventure: 30000,
      City: 16000,
      Wildlife: 22000,
      Culture: 14000,
      Food: 6000,
      Place: 12000,
    }[category] || 12000;

  return Math.round(base + score * 120);
};

export const inferBestSeason = (state = "", category = "") => {
  const value = `${state} ${category}`.toLowerCase();
  if (/ladakh|himalaya|sikkim|arunachal|himachal|uttarakhand/.test(value)) return "May-Sep";
  if (/goa|beach|kerala|tamil nadu|andaman/.test(value)) return "Nov-Feb";
  if (/rajasthan|gujarat|desert/.test(value)) return "Oct-Mar";
  return "Oct-Mar";
};
