import { compact, resolveAll } from './confusables';

const L = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const D = '0123456789';
/** Letters used to mark a year. I, O, Q, U and Z were never issued as year suffixes. */
const Y = 'ABCDEFGHJKLMNPRSTVWXY';

const times = (n: number, s: string) => Array<string>(n).fill(s);
const FORMATS: string[][] = [times(2, L).concat(times(2, D), times(3, L))];
for (let d = 1; d <= 3; d++) {
  FORMATS.push([...times(3, L), ...times(d, D), Y]); // ABC 123D, 1963–83
  FORMATS.push([Y + 'Q', ...times(d, D), ...times(3, L)]); // A123 BCD, 1983–2001
}
for (let l = 1; l <= 3; l++) for (let d = 1; d <= 4; d++) {
  FORMATS.push([...times(l, L), ...times(d, D)]);
  FORMATS.push([...times(d, D), ...times(l, L)]);
}

const SUFFIX_YEARS: Record<string, string> = {
  A: 'Feb–Dec 1963', B: '1964', C: '1965', D: '1966', E: 'Jan–Jul 1967', F: 'Aug 1967–Jul 1968', G: 'Aug 1968–Jul 1969',
  H: 'Aug 1969–Jul 1970', J: 'Aug 1970–Jul 1971', K: 'Aug 1971–Jul 1972', L: 'Aug 1972–Jul 1973', M: 'Aug 1973–Jul 1974',
  N: 'Aug 1974–Jul 1975', P: 'Aug 1975–Jul 1976', R: 'Aug 1976–Jul 1977', S: 'Aug 1977–Jul 1978', T: 'Aug 1978–Jul 1979',
  V: 'Aug 1979–Jul 1980', W: 'Aug 1980–Jul 1981', X: 'Aug 1981–Jul 1982', Y: 'Aug 1982–Jul 1983',
};

export interface RegReading {
  isUk: boolean;
  /** A corrected reading to offer. Never applied silently: plates from abroad follow other rules. */
  suggestion: string | null;
  issued: string | null;
}

export function readRegistration(input: string): RegReading {
  const t = compact(input);
  const reads = FORMATS.flatMap((f) => resolveAll(t, f) ?? []);
  const exact = reads.some((r) => r.cost === 0);
  const least = Math.min(...reads.map((r) => r.cost));
  const options = [...new Set(reads.filter((r) => r.cost === least).map((r) => r.text))];
  const suggestion = !exact && least <= 2 && options.length === 1 ? spaced(options[0]) : null;
  const year = /^[A-Z]{3}\d{1,3}([A-Z])$/.exec(exact ? t : compact(suggestion ?? ''))?.[1];
  return { isUk: exact, suggestion, issued: year ? SUFFIX_YEARS[year] ?? null : null };
}

function spaced(t: string): string {
  if (/^[A-Z]{2}\d{2}[A-Z]{3}$/.test(t)) return `${t.slice(0, 4)} ${t.slice(4)}`;
  if (/^[A-Z]\d{1,3}[A-Z]{3}$/.test(t)) return `${t.slice(0, -3)} ${t.slice(-3)}`;
  return t.replace(/^([A-Z]+)(\d)/, '$1 $2').replace(/^(\d+)([A-Z])/, '$1 $2');
}
