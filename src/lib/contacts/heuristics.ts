type Rule = {
  tag: string;
  pattern: RegExp;
};

const RULES: Rule[] = [
  {
    tag: "Family",
    pattern:
      /\b(family|mom|dad|mother|father|uncle|aunt|cousin|brother|sister|grandma|grandpa)\b/i,
  },
  {
    tag: "Work",
    pattern: /\b(work|office|colleague|coworker|workplace)\b/i,
  },
  {
    tag: "Friend",
    pattern: /\b(friend|friends|buddy)\b/i,
  },
  {
    tag: "Army",
    pattern: /\b(army|idf|reserve|miluim|8200)\b/i,
  },
  {
    tag: "Photographer",
    pattern: /\b(photo(?:grapher)?)\b/i,
  },
  {
    tag: "DJ",
    pattern: /\b(dj)\b/i,
  },
  {
    tag: "Vendor",
    pattern: /\b(vendor|florist|caterer|makeup|hair|band)\b/i,
  },
];

const HEBREW_NEEDLES: { tag: string; needles: string[] }[] = [
  { tag: "Family", needles: ["משפחה", "אמא", "אבא", "דוד", "דודה", "סבא", "סבתא"] },
  { tag: "Work", needles: ["עבודה", "משרד"] },
  { tag: "Friend", needles: ["חברים", "חבר של"] },
  { tag: "Army", needles: ["צהל", "צה״ל", "צה'ל", "מילואים"] },
  { tag: "Photographer", needles: ["צלם", "צלמת"] },
  { tag: "DJ", needles: ["תקליטן", "תקליטנית"] },
  { tag: "Vendor", needles: ["פרחים", "קייטרינג", "מאפרת", "מעצב"] },
];

export function heuristicTags(parts: {
  fullName?: string | null;
  organization?: string | null;
  note?: string | null;
  extra?: string | null;
}): string[] {
  const haystack = [
    parts.fullName,
    parts.organization,
    parts.note,
    parts.extra,
  ]
    .filter((value): value is string => Boolean(value && value.trim()))
    .join(" \n ");

  if (!haystack) {
    return [];
  }

  const tags: string[] = [];
  for (const rule of RULES) {
    if (rule.pattern.test(haystack) && !tags.includes(rule.tag)) {
      tags.push(rule.tag);
    }
  }
  for (const group of HEBREW_NEEDLES) {
    if (
      group.needles.some((needle) => haystack.includes(needle)) &&
      !tags.includes(group.tag)
    ) {
      tags.push(group.tag);
    }
  }

  if (
    (tags.includes("Photographer") || tags.includes("DJ")) &&
    !tags.includes("Vendor")
  ) {
    tags.push("Vendor");
  }

  return tags;
}
