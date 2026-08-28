export type GooglePlanKind = "document" | "spreadsheet";

export type GoogleDocLink = {
  id: string;
  kind: GooglePlanKind;
  published: boolean;
  editUrl: string;
  embedUrl: string;
};

const FILE_ID = "([a-zA-Z0-9_-]{20,})";
const DOC_PATH = new RegExp(`^/document/(?:u/\\d+/)?d/${FILE_ID}(?:/|$)`);
const SHEET_PATH = new RegExp(`^/spreadsheets/(?:u/\\d+/)?d/${FILE_ID}(?:/|$)`);
const DOC_PUB_PATH = new RegExp(
  `^/document/(?:u/\\d+/)?d/e/${FILE_ID}(?:/|$)`,
);
const SHEET_PUB_PATH = new RegExp(
  `^/spreadsheets/(?:u/\\d+/)?d/e/${FILE_ID}(?:/|$)`,
);

function hostOf(hostname: string): string {
  return hostname.replace(/^www\./, "").toLowerCase();
}

function isFileId(id: string): boolean {
  return id.length >= 20 && /^[a-zA-Z0-9_-]+$/.test(id);
}

function linkFor(
  kind: GooglePlanKind,
  id: string,
  published: boolean,
): GoogleDocLink {
  if (published) {
    if (kind === "spreadsheet") {
      const pubUrl = `https://docs.google.com/spreadsheets/d/e/${id}/pubhtml`;
      return {
        id,
        kind,
        published: true,
        editUrl: pubUrl,
        embedUrl: `${pubUrl}?widget=true&headers=false`,
      };
    }
    const pubUrl = `https://docs.google.com/document/d/e/${id}/pub`;
    return {
      id,
      kind,
      published: true,
      editUrl: pubUrl,
      embedUrl: `${pubUrl}?embedded=true`,
    };
  }

  const editUrl =
    kind === "spreadsheet"
      ? `https://docs.google.com/spreadsheets/d/${id}/edit`
      : `https://docs.google.com/document/d/${id}/edit`;
  return {
    id,
    kind,
    published: false,
    editUrl,
    embedUrl: `${editUrl}?usp=sharing&rm=minimal`,
  };
}

export function parseGoogleDocUrl(raw: string): GoogleDocLink | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }

  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return null;
  }

  if (url.protocol !== "https:") {
    return null;
  }

  const host = hostOf(url.hostname);
  if (host !== "docs.google.com" && host !== "drive.google.com") {
    return null;
  }

  const sheetPub = url.pathname.match(SHEET_PUB_PATH);
  if (sheetPub?.[1] && isFileId(sheetPub[1])) {
    return linkFor("spreadsheet", sheetPub[1], true);
  }

  const docPub = url.pathname.match(DOC_PUB_PATH);
  if (docPub?.[1] && isFileId(docPub[1])) {
    return linkFor("document", docPub[1], true);
  }

  const sheetMatch = url.pathname.match(SHEET_PATH);
  if (sheetMatch?.[1] && isFileId(sheetMatch[1])) {
    return linkFor("spreadsheet", sheetMatch[1], false);
  }

  const docMatch = url.pathname.match(DOC_PATH);
  if (docMatch?.[1] && isFileId(docMatch[1])) {
    return linkFor("document", docMatch[1], false);
  }

  const queryId = url.searchParams.get("id");
  if (queryId && isFileId(queryId) && host === "drive.google.com") {
    return linkFor("document", queryId, false);
  }

  return null;
}

export function googleDocParseMessage(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) {
    return "Paste a Google Doc or Sheet link.";
  }
  if (!parseGoogleDocUrl(trimmed)) {
    return "Paste a Google Doc or Sheet share link. View or edit is fine.";
  }
  return "";
}
