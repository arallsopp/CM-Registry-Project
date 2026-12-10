export interface Table { rows: string[][]; delimiter: string }

/** Read a spreadsheet's bytes. Excel on Windows often saves CSV in the older Windows-1252 encoding. */
export function decodeFile(bytes: Uint8Array): string {
  if ((bytes[0] === 0x50 && bytes[1] === 0x4b) || (bytes[0] === 0xd0 && bytes[1] === 0xcf)) {
    throw new Error('That’s an Excel file. In Excel, choose Save As and pick CSV, then try again.');
  }
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { return new TextDecoder('windows-1252').decode(bytes); }
}

export function parseCsv(text: string): Table {
  const src = text.replace(/^﻿/, '');
  const delimiter = guessDelimiter(src);
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const endCell = () => { row.push(cell); cell = ''; };
  const endRow = () => { endCell(); rows.push(row); row = []; };
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (src[i + 1] === '"') { cell += '"'; i++; } else quoted = false;
    } else if (c === '"' && cell === '') quoted = true;
    else if (c === delimiter) endCell();
    else if (c === '\n' || c === '\r') { if (c === '\r' && src[i + 1] === '\n') i++; endRow(); } else cell += c;
  }
  if (cell !== '' || row.length) endRow();
  return { rows, delimiter };
}

function guessDelimiter(src: string): string {
  const first = src.split(/\r?\n/, 1)[0].replace(/"[^"]*"/g, '');
  const count = (d: string) => first.split(d).length;
  return [',', ';', '\t'].reduce((best, d) => (count(d) > count(best) ? d : best));
}

export function writeCsv({ rows, delimiter }: Table): string {
  const cell = (s: string) => (s.includes(delimiter) || /["\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  // The leading mark tells Excel the file is UTF-8.
  return '﻿' + rows.map((r) => r.map(cell).join(delimiter)).join('\r\n') + '\r\n';
}
