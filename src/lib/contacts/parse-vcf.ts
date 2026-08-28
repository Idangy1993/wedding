import { assembleContact } from "@/lib/contacts/assemble";
import type { ParseIssue, ParsedContact } from "@/lib/contacts/types";

function unfold(text: string): string[] {
  const normalized = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const raw = normalized.split("\n");
  const lines: string[] = [];
  for (const line of raw) {
    if ((line.startsWith(" ") || line.startsWith("\t")) && lines.length > 0) {
      lines[lines.length - 1] += line.slice(1);
    } else {
      lines.push(line);
    }
  }
  return lines;
}

function decodeQuotedPrintable(value: string): string {
  return value
    .replace(/=\n/g, "")
    .replace(/=([0-9A-Fa-f]{2})/g, (_, hex: string) =>
      String.fromCharCode(Number.parseInt(hex, 16)),
    );
}

function unescapeVcard(value: string): string {
  return value
    .replace(/\\n/gi, "\n")
    .replace(/\\,/g, ",")
    .replace(/\\;/g, ";")
    .replace(/\\\\/g, "\\");
}

type VcardProp = {
  name: string;
  params: Record<string, string>;
  value: string;
};

function parseLine(line: string): VcardProp | null {
  const splitAt = line.indexOf(":");
  if (splitAt <= 0) {
    return null;
  }
  const keyPart = line.slice(0, splitAt);
  let value = line.slice(splitAt + 1);
  const [name, ...paramParts] = keyPart.split(";");
  if (!name) {
    return null;
  }

  const params: Record<string, string> = {};
  for (const part of paramParts) {
    const [k, v] = part.split("=");
    if (k && v) {
      params[k.toUpperCase()] = v;
    }
  }

  if ((params.ENCODING ?? "").toUpperCase() === "QUOTED-PRINTABLE") {
    value = decodeQuotedPrintable(value);
  }

  return {
    name: name.toUpperCase(),
    params,
    value: unescapeVcard(value),
  };
}

function cardToContact(
  props: VcardProp[],
  index: number,
): { contact: ParsedContact | null; error?: ParseIssue } {
  let fullName = "";
  let givenName: string | null = null;
  let familyName: string | null = null;
  let organization: string | null = null;
  let note: string | null = null;
  const emails: string[] = [];
  const phones: string[] = [];

  for (const prop of props) {
    if (prop.name === "FN") {
      fullName = prop.value;
    } else if (prop.name === "N") {
      const [family, given] = prop.value.split(";");
      familyName = family?.trim() || null;
      givenName = given?.trim() || null;
    } else if (prop.name === "ORG") {
      organization = prop.value.split(";")[0] ?? prop.value;
    } else if (prop.name === "NOTE") {
      note = prop.value;
    } else if (prop.name === "EMAIL") {
      emails.push(prop.value);
    } else if (prop.name === "TEL") {
      phones.push(prop.value);
    }
  }

  const contact = assembleContact({
    fullName,
    givenName,
    familyName,
    organization,
    note,
    emails,
    phones,
    raw: { format: "vcard", index },
  });

  if (!contact) {
    return { contact: null, error: { index, message: "Empty vCard" } };
  }
  return { contact };
}

export function parseVcard(text: string): {
  contacts: ParsedContact[];
  errors: ParseIssue[];
} {
  const lines = unfold(text);
  const contacts: ParsedContact[] = [];
  const errors: ParseIssue[] = [];
  let current: VcardProp[] | null = null;
  let cardIndex = 0;

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      continue;
    }
    if (/^BEGIN:VCARD$/i.test(trimmed)) {
      current = [];
      continue;
    }
    if (/^END:VCARD$/i.test(trimmed)) {
      if (current) {
        const parsed = cardToContact(current, cardIndex);
        if (parsed.error) {
          errors.push(parsed.error);
        }
        if (parsed.contact) {
          contacts.push(parsed.contact);
        }
        cardIndex += 1;
      }
      current = null;
      continue;
    }
    if (!current) {
      continue;
    }
    const prop = parseLine(line);
    if (prop) {
      current.push(prop);
    }
  }

  if (contacts.length === 0 && errors.length === 0) {
    errors.push({ index: 0, message: "No vCard entries found" });
  }

  return { contacts, errors };
}
