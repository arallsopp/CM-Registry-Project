import { compact, DIGITS, resolve, resolveAll } from './confusables';
import { DORETTI, ITALIA, SERIES, VIN_BLOCKS, type Range, type Series } from './series';

export interface Decoded {
  /** As it should read on the plate, e.g. "CP2727 O". */
  canonical: string;
  /** Prefix and serial without the option suffix. Two records sharing this are the same car. */
  identity: string;
  kind: 'classic' | 'wedge' | 'vin' | 'doretti';
  model: string;
  facts: { label: string; value: string }[];
  notes: string[];
  /** The notes that suggest the number is wrong. */
  warnings: string[];
  inRange: boolean;
  cost: number;
}
export interface Reading {
  best: Decoded | null;
  alternatives: Decoded[];
  /** True when the typed characters were reinterpreted to get the reading. */
  corrected: boolean;
}

const CLASSIC_SUFFIXES = ['', 'L', 'O', 'LO'];
const US_SUFFIXES = [...CLASSIC_SUFFIXES, 'U', 'UO'];
const WEDGE_SUFFIXES = (() => {
  const letters = ['U', 'L', 'F', 'A', 'C', 'M'];
  const out = [''];
  const grow = (s: string) => {
    for (const l of letters) if (!s.includes(l)) { out.push(s + l); if (s.length < 2) grow(s + l); }
  };
  grow('');
  return out;
})();

export function readCommission(input: string): Reading {
  const typed = compact(input).replace(/^SWALLOW(?=DORETTI)/, '');
  const found = new Map<string, Decoded>();
  const add = (d: Decoded | null) => {
    if (!d || d.cost > 4) return;
    const prev = found.get(d.canonical);
    if (!prev || d.cost < prev.cost) found.set(d.canonical, d);
  };
  add(readVin17(typed));
  add(readVin14(typed));
  add(readDoretti(typed));
  for (const d of readItalia(typed)) add(d);
  if (found.size === 0) for (const s of SERIES) for (const d of readSeries(input, typed, s)) add(d);

  const ranked = [...found.values()].sort((a, b) => rank(a) - rank(b));
  const best = ranked[0] ?? null;
  // An out-of-range number that also needed letters changing is a guess too far.
  if (!best || (!best.inRange && best.cost > 1)) return { best: null, alternatives: [], corrected: false };
  return {
    best,
    alternatives: ranked.slice(1).filter((d) => d.inRange && d.cost <= best.cost + 2).slice(0, 3),
    corrected: compact(best.canonical) !== typed,
  };
}
const rank = (d: Decoded) => d.cost + (d.inRange ? 0 : 10);

/** Indices in the compacted text that had a space or dash typed before them. */
function gapsIn(input: string): Set<number> {
  const gaps = new Set<number>();
  let n = 0;
  let pending = false;
  for (const c of input.toUpperCase()) {
    if (/[A-Z0-9]/.test(c)) { if (pending && n > 0) gaps.add(n); pending = false; n++; } else pending = true;
  }
  return gaps;
}

function readSeries(input: string, typed: string, s: Series): Decoded[] {
  const out: Decoded[] = [];
  const pre = resolveAll(typed.slice(0, s.prefix.length), [...s.prefix]);
  if (!pre || pre.cost > 1) return out;
  const rest = typed.slice(s.prefix.length);
  const gaps = gapsIn(input);
  const suffixes = s.kind === 'wedge' ? WEDGE_SUFFIXES : s.usSuffix ? US_SUFFIXES : CLASSIC_SUFFIXES;

  const attempt = (suffix: string, suffixCost: number, unknown: boolean) => {
    const end = rest.length - suffix.length;
    if (end < 1 || end > 6) return;
    const num = resolveAll(rest.slice(0, end), Array(end).fill(DIGITS));
    if (!num || Number(num.text) === 0) return;
    let cost = pre.cost + num.cost + suffixCost;
    // A gap inside the number suggests the split is in the wrong place.
    for (const g of gaps) if (g > s.prefix.length && g < s.prefix.length + end) cost += 2;
    out.push(decodeSeries(s, Number(num.text), suffix, cost, unknown));
  };

  for (const suffix of suffixes) {
    const tail = suffix ? resolveAll(rest.slice(-suffix.length), [...suffix]) : { cost: 0 };
    if (tail) attempt(suffix, tail.cost, false);
  }
  const odd = /\d([A-Z]{1,2})$/.exec(rest)?.[1];
  // A trailing E belongs to an engine number, not a commission number.
  if (odd && !odd.endsWith('E') && odd !== 'CO' && !suffixes.includes(odd)) attempt(odd, 3, true);
  return out;
}

function decodeSeries(s: Series, serial: number, suffix: string, cost: number, unknownSuffix: boolean): Decoded {
  if (s.prefix === 'TSF' && !unknownSuffix && isItalia('TSF', serial)) return decodeItalia('TSF', serial, suffix, cost);
  const range: Range | undefined = s.ranges.find((x) => serial >= x.from && serial <= x.to);
  const models = [...new Set(s.ranges.map((x) => x.model))];
  const model = range?.model ?? models.join(' or ');
  const notes: string[] = [];
  const facts: Decoded['facts'] = [];
  const fact = (label: string, value?: string) => value && facts.push({ label, value });
  const has = (l: string) => !unknownSuffix && suffix.includes(l);

  fact('Model', model);
  fact('Model year', range?.modelYear);
  fact('Built', range?.built);
  fact('Factory', s.factory);
  fact('Body', s.body);
  fact('Engine', s.engine);
  fact('Market', has('M') ? 'Canada' : s.market);

  const lhd = s.lhd || has('L') || has('U');
  fact('Steering', unknownSuffix && !s.lhd ? undefined : lhd ? 'Left-hand drive' : 'Right-hand drive');

  if (s.kind === 'classic') {
    if (!unknownSuffix) {
      fact('Overdrive', has('O') ? 'Fitted at the factory' : 'Not recorded on the plate');
      if (!has('O')) notes.push('Overdrive could be fitted by a dealer or later owner without the plate changing.');
    }
    if (has('U')) fact('Specification', 'US emissions');
  } else {
    if (has('F')) fact('Gearbox', '5-speed manual');
    if (has('A')) fact('Gearbox', 'Automatic');
    if (has('C')) fact('Emissions', 'Exhaust control fitted');
  }
  if (range?.note) notes.push(range.note);
  const warnings: string[] = [];
  if (!range) warnings.push(`${s.prefix}${serial} is outside the known production ranges. Check the plate, or ask a registrar.`);
  if (unknownSuffix) warnings.push(`The suffix “${suffix}” isn’t one we recognise.`);
  notes.push(...warnings);

  const identity = `${s.prefix}${serial}`;
  return { canonical: suffix ? `${identity} ${suffix}` : identity, identity, kind: s.kind, model, facts, notes, warnings, inRange: !!range, cost };
}

/* ---- Italias, built by Vignale on TR3 chassis ---- */

const isItalia = (prefix: string, serial: number) => ITALIA.some((x) => x.prefix === prefix && serial >= x.from && serial <= x.to);

function readItalia(typed: string): Decoded[] {
  return ITALIA.flatMap(({ prefix, digits }) => ['CO', 'COO', 'LCO', 'LCOO'].flatMap((ending) => {
    const m = resolveAll(typed, [...prefix, ...Array<string>(digits).fill(DIGITS), ...ending]);
    return m ? [decodeItalia(prefix, Number(m.text.slice(prefix.length, prefix.length + digits)), ending, m.cost)] : [];
  }));
}

/** `ending` is usually CO or COO, with an L before it for left-hand drive. The last batch can be recognised without. */
function decodeItalia(prefix: string, serial: number, ending: string, cost: number): Decoded {
  const inRange = isItalia(prefix, serial);
  const identity = `${prefix}${serial}`;
  const lhd = ending.startsWith('L');
  const chassisOnly = ending.includes('C');
  const overdrive = chassisOnly ? ending.endsWith('OO') : ending.includes('O');
  const built = ITALIA.find((x) => x.prefix === prefix)!.built
    || SERIES.find((s) => s.prefix === prefix)!.ranges.find((x) => serial >= x.from && serial <= x.to)?.built;
  const warnings: string[] = [];
  if (!inRange) warnings.push(`${identity} is outside the range of Italias we know of. Check the plate, or ask a registrar.`);
  if (!chassisOnly) warnings.push('This is one of the last TR3B chassis, which became Italias, so we’d expect CO or COO at the end. Check the plate.');
  else if (!lhd) warnings.push('Only about six Italias are thought to be right-hand drive. Check whether there’s an L before the CO.');
  const facts = [
    ['Model', 'Italia'], ['Chassis built', built], ['Factory', 'Chassis in Coventry, body by Vignale in Turin'], ['Body', 'Coupé'],
    ['Engine', '1991 cc 4-cylinder, twin carburettors'], ['Steering', lhd ? 'Left-hand drive' : 'Right-hand drive'],
    ['Overdrive', overdrive ? 'Fitted at the factory' : 'Not recorded on the plate'],
  ].flatMap(([label, value]) => (value ? [{ label: label!, value }] : []));
  const notes = ['An Italia also has a Vignale body number. Add it to the car’s notes.', ...warnings];
  return { canonical: ending ? `${identity} ${ending}` : identity, identity, kind: 'classic', model: 'Italia', facts, notes, warnings, inRange, cost };
}

/* ---- Swallow Dorettis ---- */

/** Their numbers are only digits, so someone has to say it's a Doretti: we read it as "DORETTI 1208". */
function readDoretti(typed: string): Decoded | null {
  const m = /^DORETTI([A-Z0-9]{2,12})$/.exec(typed);
  if (!m) return null;
  const four = resolveAll(m[1], Array<string>(4).fill(DIGITS));
  const number = four?.text ?? m[1];
  const inRange = !!four && Number(number) >= DORETTI.from && Number(number) <= DORETTI.to;
  const warnings = inRange ? [] : [`${number} is outside the usual range of Doretti numbers, ${DORETTI.from} to ${DORETTI.to}. It may be a prototype or a later car, so ask a registrar.`];
  const facts = [
    ['Model', 'Doretti'], ['Built', '1954–1955'], ['Factory', 'Walsall, by Swallow Coachbuilding'],
    ['Engine', '1991 cc 4-cylinder, twin carburettors'],
  ].map(([label, value]) => ({ label, value }));
  const notes = ['The number doesn’t say which side the steering wheel is on.', ...warnings];
  return { canonical: `DORETTI ${number}`, identity: `DORETTI${number}`, kind: 'doretti', model: 'Doretti', facts, notes, warnings, inRange, cost: four?.cost ?? 0 };
}

/** What to read a number as if it turns out to be a Doretti's, or null if it doesn't look like one. */
export function dorettiGuess(input: string): string | null {
  const t = compact(input);
  return /^1[0-2]\d\d$/.test(t) || /^(SKD|SAC)\d{3}X\d$/.test(t) || t === '100RH' ? `DORETTI ${t}` : null;
}

/* ---- VINs, 1979–81 ---- */

const six = Array(6).fill(DIGITS);
const MARKET: Record<string, string> = {
  A: 'UK or Europe', K: 'Australia', V: 'USA (49 states)', Z: 'USA (California)', L: 'Canada', J: 'Japan',
};
const STEER: Record<string, [string, string]> = {
  '3': ['Right-hand drive', 'Automatic'], '4': ['Left-hand drive', 'Automatic'],
  '7': ['Right-hand drive', '5-speed manual'], '8': ['Left-hand drive', '5-speed manual'],
};
const YEAR: Record<string, string> = { A: '1980', B: '1981', C: '1982' };

function readVin14(typed: string): Decoded | null {
  const m = resolveAll(typed, ['T', 'P', 'AKVZLJ', 'ED', 'JV', '3478', 'ABC', 'TA', ...six]);
  if (!m) return null;
  const c = m.text;
  return vin(c, m.cost, {
    v8: c[4] === 'V', market: c[2], body: c[3] === 'E' ? 'Coupé' : 'Convertible', steer: c[5], year: c[6], plant: c[7],
  }, []);
}

function readVin17(typed: string): Decoded | null {
  const m = resolveAll(typed, ['S', 'A', 'T', 'P', 'VZL', '45', '15', '48', DIGITS + 'X', 'ABC', 'A', ...six]);
  if (!m) return null;
  const c = m.text;
  const expected = checkDigit(c);
  return vin(c, m.cost, {
    v8: c[6] === '5', market: c[4], body: c[5] === '5' ? 'Coupé' : 'Convertible', steer: c[7], year: c[9], plant: c[10],
  }, c[8] === expected ? [] : [`The check digit doesn’t agree (it should be ${expected}), so at least one character has been misread.`]);
}

interface VinParts { v8: boolean; market: string; body: string; steer: string; year: string; plant: string }
function vin(c: string, cost: number, p: VinParts, warnings: string[]): Decoded {
  const serial = Number(c.slice(-6));
  const block = VIN_BLOCKS.find((b) => serial >= b.from && serial <= b.to);
  if (!block) warnings.push('The serial number is outside the known production ranges. Check the plate, or ask a registrar.');
  else if (block.plant !== p.plant) warnings.push('The factory letter and the serial number point to different factories. Check the plate.');
  const notes = [...warnings];
  if (p.market === 'J') notes.push('It is uncertain whether the Japan code was ever used.');
  const [steering, gearbox] = STEER[p.steer];
  const model = p.v8 ? 'TR8' : 'TR7';
  const facts = [
    ['Model', model], ['Model year', YEAR[p.year]], ['Built', block?.built],
    ['Factory', p.plant === 'T' ? 'Canley, Coventry' : 'Solihull'], ['Body', p.body],
    ['Engine', p.v8 ? '3528 cc V8' : '1998 cc 4-cylinder'], ['Market', MARKET[p.market]],
    ['Steering', steering], ['Gearbox', gearbox],
  ].flatMap(([label, value]) => (value ? [{ label: label!, value }] : []));
  return { canonical: c, identity: c, kind: 'vin', model, facts, notes, warnings, inRange: !!block, cost };
}

const WEIGHTS = [8, 7, 6, 5, 4, 3, 2, 10, 0, 9, 8, 7, 6, 5, 4, 3, 2];
const VALUES: Record<string, number> = {
  A: 1, B: 2, C: 3, D: 4, E: 5, F: 6, G: 7, H: 8, J: 1, K: 2, L: 3, M: 4, N: 5, P: 7, R: 9,
  S: 2, T: 3, U: 4, V: 5, W: 6, X: 7, Y: 8, Z: 9,
};
export function checkDigit(v: string): string {
  const sum = [...v].reduce((t, ch, i) => t + (VALUES[ch] ?? Number(ch)) * WEIGHTS[i], 0);
  return sum % 11 === 10 ? 'X' : String(sum % 11);
}

/* ---- Other numbers stamped on the car ---- */

/** Say so when someone has typed a different number from the commission number. */
export function identifyOther(input: string): string | null {
  const t = compact(input);
  if (/^(TS|TSF|CT|CC|CD|CF|CP|CR|CG|CL|CV|CH|CK)[0-9OIL]+[HLUC]*E$/.test(t) || /^1[0-5]E\d+/.test(t)) {
    return 'This looks like an engine number. Engines get swapped, so use the commission plate to identify the car.';
  }
  if (/^\d{1,6}(CC|CF|CP|CR|CD|CT)$/.test(t)) {
    return 'This looks like a body number. Use the number on the commission plate instead.';
  }
  return null;
}

/** Tidy an engine number, fixing lookalikes between the prefix letters and the final E. */
export function tidyEngine(input: string): string {
  const t = compact(input);
  const m = /^(TSF|TS|T5F|T5|CT|CC|CD|C0|CF|CP|CR|C6|CG|CL|CI|C1|CV|CH|CK|1[0-5]E)([0-9OQDILSBZG]+?)([HLUC]{0,2}E)$/.exec(t);
  if (!m) return input.trim().toUpperCase();
  const fixed: Record<string, string> = { T5: 'TS', T5F: 'TSF', C0: 'CD', C6: 'CG', CI: 'CL', C1: 'CL' };
  const digits = [...m[2]].map((ch) => resolve(ch, DIGITS)!.char).join('');
  return (fixed[m[1]] ?? m[1]) + digits + m[3];
}
