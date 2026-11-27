const POLICY_SECTIONS = {
  general: {
    key: "general",
    title: "General",
    keywords: new Set(["refund", "return", "policy", "money", "back", "general"]),
    windowDays: 7,
    rules: [
      "Only delivered orders are eligible for a refund. Orders that are shipped or cancelled are not.",
      "The return window is counted in calendar days from the delivery date.",
      "Return window: 7 days",
      "Only one refund request is allowed per order.",
      "Refunds are limited to the amount paid for the order.",
      "Any refund above ₹5,000 requires human review by a support specialist before it is approved.",
      "Refunds are issued to the original payment method within 5-7 business days after approval.",
    ],
  },
  electronics: {
    key: "electronics",
    title: "Electronics",
    keywords: new Set(["electronics", "phone", "mobile", "laptop", "earbuds", "headphones", "speaker", "tv", "charger", "camera", "watch"]),
    windowDays: 10,
    rules: [
      "Return window: 10 days from delivery.",
      "Product must be unused or defective; original packaging required.",
    ],
  },
  fashion: {
    key: "fashion",
    title: "Fashion",
    keywords: new Set(["fashion", "clothing", "clothes", "shirt", "jeans", "dress", "shoes", "footwear", "bag", "apparel"]),
    windowDays: 30,
    rules: [
      "Return window: 30 days from delivery.",
      "Items must be unworn with tags attached.",
    ],
  },
  home: {
    key: "home",
    title: "Home",
    keywords: new Set(["home", "kitchen", "furniture", "decor", "appliance", "bedding", "cookware"]),
    windowDays: 15,
    rules: [
      "Return window: 15 days from delivery.",
      "Large furniture items need pickup scheduling.",
    ],
  },
  grocery: {
    key: "grocery",
    title: "Grocery",
    keywords: new Set(["grocery", "food", "perishable", "snacks", "beverages"]),
    windowDays: 0,
    rules: [
      "Return window: 0 days. Perishable items are not returnable.",
      "If an item arrived damaged or spoiled, raise a ticket and a specialist will review it.",
    ],
  },
  beauty: {
    key: "beauty",
    title: "Beauty",
    keywords: new Set(["beauty", "skincare", "makeup", "cosmetics", "perfume"]),
    windowDays: 7,
    rules: [
      "Return window: 7 days from delivery.",
      "Sealed products only.",
    ],
  },
};

export function searchReturnPolicy(queryText = "") {
  const words = new Set((queryText || "").toLowerCase().match(/[a-z]+/g) || []);
  let bestKey = "general";
  let bestScore = 0;

  for (const [name, sec] of Object.entries(POLICY_SECTIONS)) {
    if (name === "general") continue;
    let score = words.has(name) ? 5 : 0;
    for (const kw of sec.keywords) {
      if (words.has(kw)) score += 1;
    }
    if (score > bestScore) {
      bestKey = name;
      bestScore = score;
    }
  }

  const sec = POLICY_SECTIONS[bestKey];
  const gen = POLICY_SECTIONS.general;
  return {
    category: sec.title,
    window_days: sec.windowDays !== null ? sec.windowDays : gen.windowDays,
    category_rules: sec.rules.map((r) => `- ${r}`).join("\n"),
    general_rules: gen.rules.map((r) => `- ${r}`).join("\n"),
    source: "return_policy",
  };
}

export function returnWindowDays(category) {
  return searchReturnPolicy(category).window_days;
}

export function getAllPolicySections() {
  return Object.values(POLICY_SECTIONS).map((s) => ({
    key: s.key,
    title: s.title,
    window_days: s.windowDays,
    rules: s.rules,
  }));
}
