export function foldName(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\u0590-\u05ff]+/g, "");
}

export function contactFingerprint(input: {
  fullName: string;
  givenName: string | null;
  familyName: string | null;
  phonesE164: string[];
  emails: string[];
}): string {
  const name =
    input.familyName && input.givenName
      ? `${foldName(input.familyName)}|${foldName(input.givenName)}`
      : foldName(input.fullName);
  const phone = input.phonesE164[0] ?? "";
  const email = (input.emails[0] ?? "").trim().toLowerCase();
  if (phone) {
    return `${name}|${phone}`;
  }
  if (email) {
    return `${name}|${email}`;
  }
  return `${name}|`;
}
