const STRIP = /[\s().\-[\]]/g;

function ilFromNational(national: string): string | null {
  const n = national.replace(/^0+/, "");
  if (!n) {
    return null;
  }
  if (/^5\d{8}$/.test(n) || /^7\d{8}$/.test(n) || /^[2-489]\d{7}$/.test(n)) {
    return `+972${n}`;
  }
  if (n.length >= 8 && n.length <= 9 && /^\d+$/.test(n)) {
    return `+972${n}`;
  }
  return null;
}

export function normalizePhone(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) {
    return null;
  }

  const withoutExt = trimmed.split(/[;xX]/)[0] ?? trimmed;
  let compact = withoutExt.replace(STRIP, "");
  if (!compact) {
    return null;
  }

  if (compact.startsWith("00")) {
    compact = `+${compact.slice(2)}`;
  }

  if (compact.startsWith("+")) {
    const digits = compact.slice(1).replace(/\D/g, "");
    if (digits.startsWith("972")) {
      return ilFromNational(digits.slice(3));
    }
    if (digits.length >= 8 && digits.length <= 15) {
      return `+${digits}`;
    }
    return null;
  }

  const digits = compact.replace(/\D/g, "");
  if (!digits) {
    return null;
  }

  if (digits.startsWith("972")) {
    return ilFromNational(digits.slice(3));
  }

  if (digits.startsWith("0")) {
    return ilFromNational(digits.slice(1));
  }

  if (/^5\d{8}$/.test(digits) || /^7\d{8}$/.test(digits)) {
    return `+972${digits}`;
  }

  if (/^[2-489]\d{7}$/.test(digits)) {
    return `+972${digits}`;
  }

  if (digits.length >= 10 && digits.length <= 15) {
    return `+${digits}`;
  }

  return null;
}

export function looksLikePhoneName(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) {
    return false;
  }
  if (normalizePhone(trimmed)) {
    return true;
  }
  const digits = trimmed.replace(/\D/g, "");
  if (digits.length < 7) {
    return false;
  }
  const letters = trimmed.replace(/[\d\s().+/\-[\]]/g, "");
  return letters.length === 0;
}

export function normalizePhones(raw: string[]): {
  original: string[];
  e164: string[];
} {
  const original: string[] = [];
  const e164: string[] = [];
  const seen = new Set<string>();

  for (const value of raw) {
    const trimmed = value.trim();
    if (!trimmed) {
      continue;
    }
    original.push(trimmed);
    const normalized = normalizePhone(trimmed);
    if (normalized && !seen.has(normalized)) {
      seen.add(normalized);
      e164.push(normalized);
    }
  }

  return { original, e164 };
}
