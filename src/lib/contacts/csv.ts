export function parseCsv(text: string): string[][] {
  const source = text.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];
    const next = source[i + 1];

    if (inQuotes) {
      if (char === '"' && next === '"') {
        field += '"';
        i += 1;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        field += char;
      }
      continue;
    }

    if (char === '"') {
      inQuotes = true;
      continue;
    }

    if (char === ",") {
      row.push(field);
      field = "";
      continue;
    }

    if (char === "\n" || (char === "\r" && next === "\n") || char === "\r") {
      row.push(field);
      field = "";
      if (row.some((cell) => cell.trim() !== "")) {
        rows.push(row);
      }
      row = [];
      if (char === "\r" && next === "\n") {
        i += 1;
      }
      continue;
    }

    field += char;
  }

  row.push(field);
  if (row.some((cell) => cell.trim() !== "")) {
    rows.push(row);
  }

  return rows;
}

export function headerIndex(headers: string[]): Map<string, number> {
  const map = new Map<string, number>();
  headers.forEach((header, index) => {
    map.set(header.trim().toLowerCase(), index);
  });
  return map;
}

export function cell(row: string[], headers: Map<string, number>, name: string): string {
  const index = headers.get(name.toLowerCase());
  if (index === undefined) {
    return "";
  }
  return row[index]?.trim() ?? "";
}

export function cellsMatching(
  row: string[],
  headers: Map<string, number>,
  pattern: RegExp,
): string[] {
  const values: string[] = [];
  for (const [name, index] of headers) {
    if (pattern.test(name)) {
      const value = row[index]?.trim();
      if (value) {
        values.push(value);
      }
    }
  }
  return values;
}
