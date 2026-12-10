/** Checks a whole list of cars, such as a registrar's spreadsheet. */
import { compact } from './confusables';
import { identifyOther, readCommission, type Decoded } from './commission';
import { an } from './expect';
import { readNearMiss } from './nearMiss';

export const ISSUES = {
  typo: 'Likely typos',
  duplicate: 'Possible duplicates',
  mismatch: 'Details that disagree',
  range: 'Outside known ranges',
  unreadable: 'Can’t be read',
  missing: 'No number',
} as const;
export type IssueKind = keyof typeof ISSUES;

/** Column positions. -1 means the list has no such column. */
export interface Columns { number: number; model: number; year: number }
/** Other columns worth importing. -1 means the list has no such column. */
export interface Extras { owner: number; memberNo: number; registration: number; engine: number; colour: number }
export interface RowCheck {
  /** Position in the table. */
  index: number;
  typed: string;
  /** The number to read, which says so if the list records the car as a Doretti. */
  number: string;
  recorded: string;
  decoded: Decoded | null;
  issues: { kind: IssueKind; message: string }[];
  suggestions: string[];
}

const cellOf = (row: string[], i: number) => (i < 0 ? '' : (row[i] ?? '').trim());
const isBlank = (row: string[]) => row.every((c) => !c.trim());
const decodes = (s: string) => !!readCommission(s).best?.inRange;

export function hasHeadings(rows: string[][]): boolean {
  return rows.length > 1 && !rows[0].some(decodes);
}

export function guessColumns(rows: string[][], headings: boolean): Columns {
  const names = headings ? rows[0].map((h) => h.toLowerCase()) : [];
  const named = (...patterns: RegExp[]) => {
    for (const p of patterns) { const i = names.findIndex((n) => p.test(n)); if (i >= 0) return i; }
    return -1;
  };
  let number = named(/comm(ission)?\b/, /\bvin\b/, /chassis/);
  if (number < 0) {
    const sample = rows.slice(headings ? 1 : 0, 60);
    const width = Math.max(0, ...rows.slice(0, 60).map((r) => r.length));
    let most = 0;
    for (let i = 0; i < width; i++) {
      const n = sample.filter((r) => decodes(r[i] ?? '')).length;
      if (n > most) { most = n; number = i; }
    }
  }
  return { number, model: named(/model/, /^type$/), year: named(/year/, /built|build date/) };
}

export function guessExtras(rows: string[][], headings: boolean): Extras {
  const names = headings ? rows[0].map((h) => h.trim().toLowerCase()) : [];
  const named = (p: RegExp) => names.findIndex((n) => p.test(n) && !/date|year/.test(n));
  return {
    owner: named(/owner|keeper|surname|^((full|member)( |'s |’s ))?name$/),
    memberNo: named(/^member$|member.*(no\b|num|id\b)/),
    registration: named(/^reg\b|registration|plate/),
    engine: named(/engine/),
    colour: named(/colou?r/),
  };
}

/** "Triumph TR4a IRS" is a TR4A. Null when it doesn't say. */
export function readModel(text: string): string | null {
  if (/doretti/i.test(text)) return 'Doretti';
  if (/\bitalia\b/i.test(text)) return 'Italia';
  const m = /TR[\s-]*(250|[2-8])[\s-]*([AB](?![A-Z]))?/i.exec(text);
  if (!m) return null;
  const model = `TR${m[1]}${(m[2] ?? '').toUpperCase()}`;
  if (model === 'TR7' && /sprint/i.test(text)) return 'TR7 Sprint';
  return ['TR2', 'TR3', 'TR3A', 'TR3B', 'TR4', 'TR4A', 'TR5', 'TR250', 'TR6', 'TR7', 'TR8'].includes(model) ? model : `TR${m[1]}`;
}

export function readYear(text: string): number | null {
  const full = /(?:^|\D)(19[5-9]\d|20\d\d)(?:\D|$)/.exec(text)?.[1];
  if (full) return Number(full);
  const short = /^\d{1,2}[/.-]\d{1,2}[/.-]([5-9]\d)$/.exec(text)?.[1] ?? /^'?([5-8]\d)$/.exec(text)?.[1];
  return short ? 1900 + Number(short) : null;
}

/** Every year the decoder mentions for this car. */
function yearsOf(d: Decoded): number[] {
  const text = d.facts.filter((f) => f.label === 'Model year' || f.label === 'Built').map((f) => f.value).join(' ');
  return [...text.matchAll(/19\d\d/g)].map((m) => Number(m[0]));
}

export function checkList(rows: string[][], cols: Columns, headings: boolean): RowCheck[] {
  const out: RowCheck[] = [];
  const same = new Map<string, RowCheck[]>();
  rows.forEach((row, index) => {
    if ((headings && index === 0) || isBlank(row)) return;
    const check = checkRow(cellOf(row, cols.number), cellOf(row, cols.model), cellOf(row, cols.year), index);
    out.push(check);
    const id = check.decoded?.identity ?? compact(check.typed);
    if (id) same.set(id, [...(same.get(id) ?? []), check]);
  });
  for (const group of same.values()) {
    if (group.length < 2) continue;
    for (const c of group) {
      const others = group.filter((x) => x !== c).map((x) => x.index + 1);
      c.issues.push({ kind: 'duplicate', message: `Looks like the same car as row${others.length > 1 ? 's' : ''} ${others.slice(0, 5).join(', ')}${others.length > 5 ? ' and others' : ''}.` });
    }
  }
  return out;
}

function checkRow(typed: string, recorded: string, yearText: string, index: number): RowCheck {
  const model = readModel(recorded);
  const number = model === 'Doretti' && typed && !/doretti/i.test(typed) ? `DORETTI ${typed}` : typed;
  const check: RowCheck = { index, typed, number, recorded, decoded: null, issues: [], suggestions: [] };
  const issue = (kind: IssueKind, message: string) => check.issues.push({ kind, message });
  if (!typed) { issue('missing', 'There’s no commission number or VIN.'); return check; }

  const reading = readCommission(number);
  let d = reading.best;
  if (!d) {
    const near = readNearMiss(typed);
    check.suggestions = near?.suggestions.map((s) => s.canonical) ?? [];
    issue('unreadable', identifyOther(typed) ?? near?.problem ?? 'This isn’t a commission number or VIN we can read.');
    return check;
  }

  // Believe the recorded model if it settles how to read an ambiguous last character.
  const better = model && d.model !== model ? reading.alternatives.find((a) => a.model === model) : undefined;
  if (better) {
    check.suggestions = [better.canonical];
    issue('typo', `As typed this is a ${d.model}, but it’s recorded as a ${model}. ${better.canonical} would be a ${model}.`);
    d = better;
  } else if (reading.corrected && d.inRange) {
    const options = [d, ...reading.alternatives].filter((x) => compact(x.canonical) !== compact(number));
    check.suggestions = options.map((x) => x.canonical);
    issue('typo', `Probably ${check.suggestions.join(', or possibly ')}.`);
  }
  check.decoded = d;

  if (!d.inRange) issue('range', d.notes.find((n) => n.includes('outside')) ?? 'This is outside the known production ranges.');
  for (const n of d.notes) if (n.startsWith('The check digit') || n.startsWith('The factory letter')) issue('mismatch', n);
  if (model && !d.model.split(' or ').includes(model)) issue('mismatch', `Recorded as ${an(model)}, but the number is ${an(d.model)}.`);

  const year = readYear(yearText);
  const known = yearsOf(d);
  // Cars were often registered a year or two after they were built, so allow some slack.
  if (year && known.length && (year < Math.min(...known) - 1 || year > Math.max(...known) + 2)) {
    issue('mismatch', `Recorded as ${year}, but the number points to ${[...new Set([Math.min(...known), Math.max(...known)])].join(' to ')}.`);
  }
  return check;
}

/** The list with accepted corrections applied, and what we found added at the end of each row. */
export function correctedRows(rows: string[][], cols: Columns, headings: boolean, checks: RowCheck[], accepted: ReadonlyMap<number, string>): string[][] {
  const byIndex = new Map(checks.map((c) => [c.index, c]));
  const width = Math.max(0, ...rows.map((r) => r.length));
  return rows.map((row, i) => {
    const padded = [...row, ...Array<string>(width - row.length).fill('')];
    if (headings && i === 0) return [...padded, 'Check result', 'Number before', 'Decoded model', 'Decoded model year'];
    const c = byIndex.get(i);
    if (!c) return [...padded, '', '', '', ''];
    const fix = accepted.get(i);
    const before = row[cols.number] ?? '';
    if (fix !== undefined) padded[cols.number] = fix;
    const d = fix !== undefined ? readCommission(fix).best : c.decoded;
    // A correction settles the number itself. Anything else still needs a person.
    const left = c.issues.filter((x) => !(fix !== undefined && (x.kind === 'typo' || x.kind === 'unreadable')));
    const result = [fix !== undefined ? 'Number corrected.' : '', ...left.map((x) => x.message)].filter(Boolean).join(' ') || 'OK';
    return [...padded, result, fix !== undefined ? before : '', d?.model ?? '', d?.facts.find((f) => f.label === 'Model year')?.value ?? ''];
  });
}

/** For showing the idea without anyone's real records. */
export const SAMPLE = `Ref,Model,Commission no,Numberplate,Year,Owner,Membership no
1,TR5,CP2727 O,,1968,Pat Example,10001
2,TR5,CP1840,,1968,Sam Sample,10002
3,TR5,CP 2727 0,,1968,,
4,TR4A,CTC 64SOO L,,1966,Jo Placeholder,10004
5,TR6,CP26OI2 O,,1969,,
6,TR6,CF1250U,,1973,Alex Specimen,10006
7,TR4,CTC58211,,1965,Chris Testcase,10007
8,TR3A,TS 45210 LO,,1959,,
9,TR3A,T5 61022 L,,1960,,
10,TR2,TS 4410,,1954,Lee Fictional,10010
11,TR2,TS 4410 O,,1954,,
12,TR8,TPAZDV8204667,,1980,,
13,TR7,ACG12650 F,,1977,Robin Madeup,10013
14,TR6,CP9999,,1971,,
15,TR250,CD5110E,,1968,Kim Pretend,10015
16,TR4,CT 18950,,1968,,
17,TR6,,,1972,,
18,TR8,SATPV458XBA407609,,1981,,
19,TR3B,TCF1204 L,,1962,,
20,TR7,TPADJ7AA405120,,1981,Ray Invented,10020
`;
