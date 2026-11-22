import { foldName } from "@/lib/contacts/fingerprint";
import { displayPhone } from "@/lib/pipeline";
import { splitGivenFamily } from "@/lib/names/parse";
import type {
  NameListCandidate,
  NameListConfidence,
  NameListMatchRow,
  NameListPerson,
  ParsedName,
} from "@/lib/names/types";

type IndexedPerson = NameListCandidate & {
  foldedFull: string;
  foldedGiven: string | null;
  foldedFamily: string | null;
  tokens: string[];
  phonesE164: string[];
};

function tokensOf(value: string): string[] {
  return value
    .split(/\s+/)
    .map((part) => foldName(part))
    .filter(Boolean);
}

function personKey(person: NameListPerson): string {
  return person.contactId ?? `guest:${person.guestId ?? person.displayName}`;
}

export function toCandidate(person: NameListPerson): NameListCandidate {
  return {
    key: personKey(person),
    contactId: person.contactId,
    guestId: person.guestId,
    displayName: person.displayName,
    phone: displayPhone(person),
    alreadyInvited: person.alreadyInvited,
  };
}

function indexPerson(person: NameListPerson): IndexedPerson {
  const split = splitGivenFamily(person.displayName);
  const given = person.givenName?.trim() || split.givenName;
  const family = person.familyName?.trim() || split.familyName;
  const foldedGiven = given ? foldName(given) : null;
  const foldedFamily = family ? foldName(family) : null;
  return {
    ...toCandidate(person),
    foldedFull: foldName(person.displayName),
    foldedGiven: foldedGiven || null,
    foldedFamily: foldedFamily || null,
    tokens: tokensOf(person.displayName),
    phonesE164: person.phonesE164,
  };
}

function pairKey(given: string | null, family: string | null): string | null {
  if (!given || !family) {
    return null;
  }
  return `${family}|${given}`;
}

function isExact(name: ParsedName, person: IndexedPerson): boolean {
  const folded = foldName(name.displayName);
  if (folded && folded === person.foldedFull) {
    return true;
  }
  const nameGiven = name.givenName ? foldName(name.givenName) : null;
  const nameFamily = name.familyName ? foldName(name.familyName) : null;
  const namePair = pairKey(nameGiven, nameFamily);
  const personPair = pairKey(person.foldedGiven, person.foldedFamily);
  if (namePair && personPair && namePair === personPair) {
    return true;
  }
  if (namePair && personPair) {
    const swapped = pairKey(nameFamily, nameGiven);
    if (swapped && swapped === personPair) {
      return true;
    }
  }
  return false;
}

function isFamilyOnly(name: ParsedName): boolean {
  return Boolean(name.familyName && !name.givenName);
}

function isFuzzy(name: ParsedName, person: IndexedPerson): boolean {
  const folded = foldName(name.displayName);
  const nameGiven = name.givenName ? foldName(name.givenName) : folded;
  const nameFamily = name.familyName ? foldName(name.familyName) : null;

  if (isFamilyOnly(name) && nameFamily) {
    return Boolean(person.foldedFamily && person.foldedFamily === nameFamily);
  }

  const singleToken = !name.familyName || name.givenName === name.displayName;
  if (singleToken && nameGiven && nameGiven.length >= 2) {
    if (person.foldedGiven && person.foldedGiven === nameGiven) {
      return true;
    }
    if (person.tokens[0] && person.tokens[0] === nameGiven) {
      return true;
    }
    return false;
  }

  const nameTokens = tokensOf(name.displayName);
  if (
    nameTokens.length >= 2 &&
    nameTokens.every((token) => person.tokens.includes(token))
  ) {
    return true;
  }
  return false;
}

function hitsOf(
  name: ParsedName,
  people: IndexedPerson[],
  predicate: (name: ParsedName, person: IndexedPerson) => boolean,
): IndexedPerson[] {
  return people.filter((person) => predicate(name, person));
}

function rowOf(
  index: number,
  name: ParsedName,
  confidence: NameListConfidence,
  hits: IndexedPerson[],
): NameListMatchRow {
  const suggested = confidence !== "ambiguous" && hits.length === 1 ? hits[0] : null;
  return {
    index,
    name,
    confidence,
    suggested: suggested
      ? {
          key: suggested.key,
          contactId: suggested.contactId,
          guestId: suggested.guestId,
          displayName: suggested.displayName,
          phone: suggested.phone,
          alreadyInvited: suggested.alreadyInvited,
        }
      : null,
    alternatives: hits.map((hit) => ({
      key: hit.key,
      contactId: hit.contactId,
      displayName: hit.displayName,
      guestId: hit.guestId,
      phone: hit.phone,
      alreadyInvited: hit.alreadyInvited,
    })),
  };
}

export function matchNameList(
  names: ParsedName[],
  people: NameListPerson[],
): NameListMatchRow[] {
  const indexed = people.map(indexPerson);
  const claimed = new Set<string>();
  const rows: Array<NameListMatchRow | null> = names.map(() => null);

  function openHits(hits: IndexedPerson[]): IndexedPerson[] {
    return hits.filter((person) => !claimed.has(person.key));
  }

  function claim(
    index: number,
    name: ParsedName,
    hits: IndexedPerson[],
    confidence: NameListConfidence,
  ) {
    const hit = hits[0];
    if (hit && hits.length === 1) {
      claimed.add(hit.key);
    }
    rows[index] = rowOf(index, name, confidence, hits);
  }

  names.forEach((name, index) => {
    if (!name.phoneE164) {
      return;
    }
    const hits = indexed.filter((person) =>
      person.phonesE164.includes(name.phoneE164!),
    );
    const open = openHits(hits);
    if (hits.length === 1 && open.length === 1) {
      claim(index, name, open, "exact");
    } else if (hits.length > 1) {
      rows[index] = rowOf(
        index,
        name,
        "ambiguous",
        open.length > 0 ? open : hits,
      );
    }
  });

  names.forEach((name, index) => {
    if (rows[index]) {
      return;
    }
    const hits = hitsOf(name, indexed, isExact);
    const open = openHits(hits);
    if (hits.length === 1 && open.length === 1) {
      claim(index, name, open, "exact");
    } else if (hits.length > 1) {
      rows[index] = rowOf(
        index,
        name,
        "ambiguous",
        open.length > 0 ? open : hits,
      );
    }
  });

  names.forEach((name, index) => {
    if (rows[index]) {
      return;
    }
    const hits = hitsOf(name, indexed, isFuzzy);
    const open = openHits(hits);
    if (hits.length === 1 && open.length === 1) {
      claim(index, name, open, "unique_given");
    } else if (hits.length > 1) {
      rows[index] = rowOf(
        index,
        name,
        "ambiguous",
        open.length > 0 ? open : hits,
      );
    } else {
      rows[index] = rowOf(index, name, "none", []);
    }
  });

  return rows.map((row, index) => {
    if (row) {
      return row;
    }
    return rowOf(index, names[index]!, "none", []);
  });
}

export function filterDirectory(
  query: string,
  directory: NameListCandidate[],
  claimedKeys: Set<string>,
): NameListCandidate[] {
  const folded = foldName(query.trim());
  return directory.filter((person) => {
    if (claimedKeys.has(person.key)) {
      return false;
    }
    if (!folded) {
      return true;
    }
    const digits = query.replace(/\D/g, "");
    return (
      foldName(person.displayName).includes(folded) ||
      (digits.length >= 3 &&
        person.phone.replace(/\D/g, "").includes(digits))
    );
  });
}
