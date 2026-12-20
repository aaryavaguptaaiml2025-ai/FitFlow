/**
 * RFC 4180 CSV serialization with spreadsheet formula-injection protection.
 */
export function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  let str = String(value);
  // Prevent Excel/Sheets formula injection on user-supplied values
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function toCsv(headers: string[], rows: Array<Record<string, unknown>>, keys: string[]): string {
  const headerLine = headers.map(escapeCsvCell).join(',');
  const dataLines = rows.map((row) => keys.map((k) => escapeCsvCell(row[k])).join(','));
  return [headerLine, ...dataLines].join('\r\n');
}
