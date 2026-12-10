/** The decoder run backwards: from what someone knows about a car to what its number should look like. */
import { checkDigit, identifyOther, readCommission } from './commission';
import { compact } from './confusables';
import { readNearMiss } from './nearMiss';
import { DORETTI, ITALIA, SERIES, VIN_BLOCKS } from './series';

export const FACETS = {
  year: 'Model year', axle: 'Rear suspension', engine: 'Engine', fuel: 'Fuel system', body: 'Body',
  market: 'Sold new in', steering: 'Steering', gearbox: 'Gearbox', overdrive: 'Overdrive',
} as const;
export type Facet = keyof typeof FACETS;
export type Choices = Partial<Record<Facet, string>>;

export const MODELS = ['TR2', 'TR3', 'TR3A', 'TR3B', 'TR4', 'TR4A', 'TR5', 'TR250', 'TR6', 'TR7', 'TR7 Sprint', 'TR8', 'Doretti', 'Italia'];

/** One kind of number a car could carry, and what it would say about the car. */
interface Variant {
  form: 'classic' | 'wedge' | 'vin14' | 'vin17';
  facets: Partial<Record<Facet, string[]>>;
  from: number;
  to: number;
  /** Commission numbers: the prefix. VINs: the characters before the serial, with `#` for the check digit. */
  prefix: string;
  suffix: string;
  note?: string;
}

const LHD = 'Left-hand drive';
const RHD = 'Right-hand drive';
const FOUR_SPEED = '4-speed manual';
const FIVE_SPEED = '5-speed manual';
const AUTO = 'Automatic';
const UK = 'UK or Europe';
const AUS = 'Australia';
const US = 'USA, except California';
const CAL = 'California';
const CAN = 'Canada';

/** "1979–80" covers two years. */
function years(text: string): string[] {
  const [a, b] = text.replace('½', '').split('–');
  return b ? [a, b.length === 2 ? a.slice(0, 2) + b : b] : [a];
}

function buildVariants(): Map<string, Variant[]> {
  const all = new Map<string, Variant[]>(MODELS.map((m) => [m, []]));
  for (const s of SERIES) {
    if (s.prefix === 'ICTC') continue; // Belgian kits: read as CTC when checking
    for (const r of s.ranges) {
      const add = (suffix: string, facets: Variant['facets']) => all.get(r.model)!.push({
        form: s.kind, prefix: s.prefix, from: r.from, to: r.to, suffix, note: r.note, facets: { year: years(r.modelYear), ...facets },
      });
      if (s.kind === 'classic') {
        const solid = r.model === 'TR4A' && s.prefix === 'CT';
        const left = s.lhd || solid;
        const ends = s.prefix === 'CF' ? ['U'] : s.prefix === 'CC' && r.modelYear === '1972' ? ['L', 'U'] : left ? ['L'] : ['', 'L'];
        for (const end of ends) for (const od of ['', 'O']) {
          add(end + od, {
            axle: r.model === 'TR4A' ? [solid ? 'Solid axle' : 'Independent'] : undefined,
            engine: r.model === 'TR3B' ? [s.engine.slice(0, 7)] : undefined,
            fuel: r.model === 'TR6' ? [s.engine.includes('injection') ? 'Petrol injection' : 'Carburettors'] : undefined,
            steering: [end ? LHD : RHD],
            overdrive: [od ? 'Fitted at the factory' : 'Not fitted at the factory'],
          });
        }
      } else {
        const us = !!s.lhd;
        const boxes = r.model === 'TR7' ? [FOUR_SPEED, FIVE_SPEED, AUTO] : r.model === 'TR8' ? [FIVE_SPEED, AUTO] : [undefined];
        for (const steer of us ? [LHD] : [RHD, LHD]) for (const box of boxes) {
          const letter = box === AUTO ? 'A' : box === FIVE_SPEED && r.model === 'TR7' ? 'F' : '';
          add((us ? 'U' : steer === LHD ? 'L' : '') + letter, {
            body: s.body ? [s.body] : undefined, market: us ? [US, CAL, CAN] : s.market ? [UK, AUS] : undefined,
            steering: [steer], gearbox: box ? [box] : undefined,
          });
        }
      }
    }
  }

  for (const { prefix, from, to } of ITALIA) for (const left of ['L', '']) for (const od of ['', 'O']) {
    all.get('Italia')!.push({
      form: 'classic', prefix, from, to, suffix: `${left}CO${od}`,
      facets: { steering: [left ? LHD : RHD], overdrive: [od ? 'Fitted at the factory' : 'Not fitted at the factory'] },
    });
  }
  all.get('Doretti')!.push({ form: 'classic', prefix: 'DORETTI', ...DORETTI, suffix: '', facets: {} });

  const markets: [string, string][] = [['A', UK], ['K', AUS], ['V', US], ['Z', CAL], ['L', CAN]];
  const gears: [string, string, string][] = [['3', RHD, AUTO], ['4', LHD, AUTO], ['7', RHD, FIVE_SPEED], ['8', LHD, FIVE_SPEED]];
  for (const b of VIN_BLOCKS) for (const [mk, market] of markets) for (const body of ['Coupé', 'Convertible']) {
    for (const model of ['TR7', 'TR8']) for (const [g, steer, box] of gears) {
      const na = 'VZL'.includes(mk);
      if (na ? steer === RHD : mk === 'K' && steer === LHD) continue;
      const late = b.from >= 402001;
      const base = { from: b.from, to: b.to, suffix: '', facets: { year: [late ? '1981' : '1980'], body: [body], market: [market], steering: [steer], gearbox: [box] } };
      if (!na || b.from < 406001) {
        all.get(model)!.push({ ...base, form: 'vin14', prefix: `TP${mk}${body === 'Coupé' ? 'E' : 'D'}${model === 'TR7' ? 'J' : 'V'}${g}${late && na ? 'B' : 'A'}${b.plant}` });
      }
      if (na && late && b.plant === 'A') {
        all.get(model)!.push({ ...base, form: 'vin17', prefix: `SATP${mk}${body === 'Coupé' ? '5' : '4'}${model === 'TR7' ? '1' : '5'}${g}#BA` });
      }
    }
  }
  return all;
}
const VARIANTS = buildVariants();

const allows = (v: Variant, choices: Choices, except?: Facet) =>
  (Object.entries(choices) as [Facet, string][]).every(([f, x]) => !x || f === except || !v.facets[f] || v.facets[f]!.includes(x));

/** The questions worth asking about this model, with only the answers that fit those already given. */
export function questions(model: string, choices: Choices): { facet: Facet; options: string[] }[] {
  const all = VARIANTS.get(model) ?? [];
  return (Object.keys(FACETS) as Facet[]).flatMap((facet) => {
    const values = (vs: Variant[]) => [...new Set(vs.flatMap((v) => v.facets[facet] ?? []))];
    if (values(all).length < 2) return [];
    const options = values(all.filter((v) => allows(v, choices, facet)));
    if (facet === 'year') options.sort();
    return [{ facet, options }];
  });
}

export interface Part { text: string; meaning: string }
export interface Pattern { label: string; plate: string; gist: string; parts: Part[] }

const PREFIXES: Record<string, string> = {
  TS: 'TR2, TR3 or TR3A', TSF: 'TR3B with the 1991 cc engine', TCF: 'TR3B with the 2138 cc engine',
  CP: 'petrol injection: TR5, and TR6 up to 1972', CR: 'petrol injection TR6 from 1973', CD: 'TR250',
  CC: 'carburettor TR6 up to 1972', CF: 'carburettor TR6 from 1973', CTC: 'TR4A with independent rear suspension',
  ACL: 'North American coupé, 1975 to 1976', ACG: 'coupé for the UK, Europe or Australia', ACW: 'North American coupé, 1977 to 1978',
  ACH: 'TR7 Sprint', ACN: 'pilot-production TR8', ACT: 'prototype convertible', TCG: 'Canley coupé for the UK, Europe or Australia',
  TCW: 'Canley coupé for North America', TCN: 'TR8 coupé', TCT: 'TR7 convertible for North America', TCV: 'TR8 convertible for North America',
};
const SUFFIXES: Record<string, string> = {
  L: 'left-hand drive', O: 'factory overdrive', U: 'North American specification', F: '5-speed gearbox', A: 'automatic gearbox',
};

const list = (xs: string[], word: string) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} ${word} ${xs.at(-1)}`);
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
export const an = (model: string) => `${model === 'Italia' ? 'an' : 'a'} ${model}`;
const uniq = <T>(xs: T[]) => [...new Set(xs)];

export function expected(model: string, choices: Choices): { patterns: Pattern[]; notes: string[] } {
  const fits = (VARIANTS.get(model) ?? []).filter((v) => allows(v, choices));
  const groups = new Map<string, Variant[]>();
  for (const v of fits) {
    const key = v.form.startsWith('vin') ? v.form : v.prefix;
    groups.set(key, [...(groups.get(key) ?? []), v]);
  }
  return {
    patterns: [...groups.values()].map((vs) => (vs[0].form === 'vin14' || vs[0].form === 'vin17' ? vinPattern(vs) : numberPattern(vs, model))),
    notes: choices.year ? uniq(fits.flatMap((v) => v.note ?? [])).filter((n) => !/^(CTC marks|A CT prefix)/.test(n)) : [],
  };
}

function spans(vs: Variant[]): string {
  const sorted = uniq(vs.map((v) => `${v.from}-${v.to}`)).map((s) => s.split('-').map(Number)).sort((a, b) => a[0] - b[0]);
  const merged: number[][] = [];
  for (const [from, to] of sorted) {
    const last = merged.at(-1);
    if (last && from <= last[1] + 1) last[1] = Math.max(last[1], to); else merged.push([from, to]);
  }
  return list(merged.map(([a, b]) => `${a} to ${b}`), 'or');
}

function numberPattern(vs: Variant[], model: string): Pattern {
  const { prefix, form } = vs[0];
  if (model === 'Doretti') {
    return {
      label: 'Chassis no.', gist: 'Swallow Doretti', plate: '••••',
      parts: [{ text: 'Number', meaning: `4 digits, probably from ${spans(vs)}. A few prototypes and later cars are different` }],
    };
  }
  if (model === 'Italia') return italiaPattern(vs);
  const lens = vs.flatMap((v) => [String(v.from).length, String(v.to).length]);
  const [low, high] = [Math.min(...lens), Math.max(...lens)];
  const ends = uniq(vs.map((v) => v.suffix));
  const must = ends.length === 1 ? ends[0] : '';
  const meaning = prefix === 'CT' ? (model === 'TR4A' ? 'TR4A with a solid rear axle, sold in the USA' : 'TR4') : PREFIXES[prefix];
  const parts: Part[] = [
    { text: prefix, meaning: cap(meaning) },
    { text: 'Number', meaning: `${low === high ? `${low} digits` : `${low} to ${high} digits`}, from ${spans(vs)}` },
  ];
  const letters = uniq([...ends.join('')]);
  if (!letters.length) parts.push({ text: 'No letters after', meaning: 'An L would mean left-hand drive' + (form === 'classic' ? ', and an O factory overdrive' : '') });
  for (const l of letters) parts.push({ text: `${l} at the end`, meaning: cap(`${ends.every((e) => e.includes(l)) ? '' : 'Only if it has '}${SUFFIXES[l]}`.replace(/^Only if it has left-hand drive/, 'Only if it is left-hand drive')) });
  if (form === 'wedge') parts.push({ text: 'Other letters', meaning: `The letters can be in any order, and there may be a C (exhaust control)${vs[0].suffix.includes('U') ? ' or M (Canada)' : ''}` });
  return { label: 'Commission no.', gist: cap(meaning), plate: `${prefix} ${'•'.repeat(high)}${must ? ` ${must}` : ''}`, parts };
}

function italiaPattern(vs: Variant[]): Pattern {
  const { prefix, from, to } = vs[0];
  const ends = uniq(vs.map((v) => v.suffix));
  const dots = '•'.repeat(String(from).length);
  const late = prefix === 'TSF';
  const parts: Part[] = [
    { text: prefix, meaning: late ? 'TR3B chassis' : 'TR3A chassis' },
    { text: 'Number', meaning: late ? `3 digits, from ${from} to ${to}` : `5 digits, from ${from} up` },
  ];
  if (ends.some((e) => e.startsWith('L'))) parts.push({ text: 'L', meaning: `${ends.every((e) => e.startsWith('L')) ? 'Left' : 'Only if it is left'}-hand drive, as nearly all were` });
  if (ends.some((e) => !e.endsWith('OO'))) parts.push({ text: 'CO at the end', meaning: 'Chassis only' });
  if (ends.some((e) => e.endsWith('OO'))) parts.push({ text: 'COO at the end', meaning: 'Chassis only, with factory overdrive' });
  return { label: 'Commission no.', gist: late ? 'Italia from the last batch' : 'Italia', plate: `${prefix} ${dots}${ends.length === 1 ? ` ${ends[0]}` : ''}`, parts };
}

const POS14: [string, Record<string, string>][] = [
  ['Market', { A: UK, K: AUS, V: US, Z: CAL, L: CAN }], ['Body', { E: 'coupé', D: 'convertible' }],
  ['Engine', { J: '2-litre TR7', V: 'V8 TR8' }], ['Steering and gearbox', { 3: 'right-hand drive automatic', 4: 'left-hand drive automatic', 7: 'right-hand drive manual', 8: 'left-hand drive manual' }],
  ['Year', { A: '1980 (and 1981 outside North America)', B: '1981' }], ['Factory', { T: 'Canley', A: 'Solihull' }],
];
const POS17: [string, Record<string, string>][] = [
  POS14[0], ['Body', { 5: 'coupé', 4: 'convertible' }], ['Engine', { 1: '2-litre TR7', 5: 'V8 TR8' }], POS14[3],
  ['Check digit', { '#': 'worked out from the rest, 0 to 9 or X' }], POS14[4], POS14[5],
];

function vinPattern(vs: Variant[]): Pattern {
  const long = vs[0].form === 'vin17';
  const start = long ? 'SATP' : 'TP';
  const parts: Part[] = [{ text: start, meaning: long ? 'Triumph TR7 or TR8, built in the UK' : 'Triumph TR7 or TR8' }];
  let plate = start;
  (long ? POS17 : POS14).forEach(([name, codes], i) => {
    const seen = uniq(vs.map((v) => v.prefix[start.length + i]));
    plate += seen.length === 1 && seen[0] !== '#' ? seen[0] : '•';
    if (seen[0] === '#') parts.push({ text: 'Any', meaning: `${name}: ${codes['#']}` });
    else parts.push({ text: list(seen, 'or'), meaning: `${name}: ${list(seen.map((c) => (seen.length > 1 ? `${c} is ${codes[c]}` : codes[c])), 'or')}` });
  });
  parts.push({ text: 'Number', meaning: `6 digits, from ${spans(vs)}` });
  return { label: 'VIN', gist: long ? 'Longer VIN, North America from 1981' : 'VIN, from late 1979', plate: plate + '••••••', parts };
}

/* ---- Other numbers people mistake for it, and where to look ---- */

export function about(model: string): { places: string[]; notThis: string[] } {
  const wedge = /TR[78]/.test(model);
  const six = ['TR5', 'TR250', 'TR6'].includes(model);
  // From Chris M, with online sources as the second place to try:
  // Moss, Rimmer and the Vintage Triumph Register (left door post, TR6); Triumph Wedge Owners (rear edge of a door).
  // Nobody has confirmed the TR3B, so it borrows from the TR3A.
  // The Doretti and Italia are from photos of two cars each, listed in IDEAS.md.
  const bulkhead = 'The right-hand side of the bulkhead, next to the master cylinder on right-hand drive cars';
  const places = wedge ? ['The left front suspension turret. It’s a small plate', 'The rear edge of one of the doors']
    : model === 'TR6' ? ['Before November 1972: the left front wheel arch, under the bonnet', 'From November 1972: the right-hand door post, or the left on US cars. It’s a larger plate']
    : six ? ['The left front wheel arch, under the bonnet']
    : model.startsWith('TR4') ? ['The flat part of the bulkhead on the left, by the washer bottle. It’s a small plate']
    : model === 'TR2' || model === 'TR3' ? [`${bulkhead}. It’s a large square plate`]
    : model === 'Doretti' ? ['The shelf in front of the bulkhead, beside the battery, on the driver’s side. It’s a brass plate']
    : model === 'Italia' ? ['High on the right-hand side of the bulkhead. It’s a Triumph plate, like a TR3’s']
    : [`${bulkhead}. It’s a smaller plate than on the TR2 and TR3`];
  const engine: Record<string, string> = {
    TR2: 'TS12345E', TR3: 'TS12345E', TR3A: 'TS12345E', TR3B: 'TSF123E', TR4: 'CT12345E', TR4A: 'CT12345E',
    TR5: 'CP1234E', TR250: 'CC1234E', TR6: 'CP12345E or CC12345E',
    Doretti: 'TS1234E', Italia: 'TS12345E',
  };
  const notThis: string[] = [];
  if (engine[model]) notThis.push(`An engine number usually ends in E, such as ${engine[model]}.`);
  if (['TR4', 'TR4A'].includes(model)) notThis.push('A body number has its letters last, such as 12345CT.');
  if (model === 'TR250' || model === 'TR6') notThis.push('A body number has its letters last, such as 12345CC.');
  if (model === 'TR7') notThis.push('An engine number starts with CL, CG, CV or CK.');
  if (model === 'TR8') notThis.push('An engine number starts with a number between 10E and 15E.');
  if (model === 'Doretti') notThis.push('The body number is on the same plate, below the chassis number.');
  if (model === 'Italia') notThis.push('The Vignale number is a separate number, from 1 to about 330.');
  if (wedge) notThis.push('The body number is on a small tag by a bonnet hinge, or on a suspension tower.');
  return { places, notThis };
}

/* ---- Does this number suit that car? ---- */

export type Fit = { verdict: 'fits' | 'differs' | 'unknown'; messages: string[]; reads: string | null };

export function checkFit(model: string, choices: Choices, typed: string): Fit {
  const input = model === 'Doretti' && !/doretti/i.test(typed) ? `DORETTI ${typed}` : typed;
  const d = readCommission(input).best;
  if (!d) {
    const why = identifyOther(input) ?? readNearMiss(input)?.problem ?? 'We can’t read that as a commission number or VIN.';
    return { verdict: 'unknown', messages: [why], reads: null };
  }
  const reads = d.canonical;
  if (!d.inRange) return { verdict: 'unknown', messages: [d.notes.find((n) => n.includes('outside')) ?? 'That number is outside the known production ranges.'], reads };
  if (d.model !== model) return { verdict: 'differs', messages: [`${reads} is ${an(d.model)} number, not ${an(model)}.${model === 'Italia' ? ' An Italia’s number ends in CO or COO.' : ''}`], reads };

  const same = VARIANTS.get(model)!.filter((v) => matches(v, d.identity, d.kind === 'vin'));
  if (!same.length) return { verdict: 'unknown', messages: [`${reads} is a ${model} number, but an unusual one. Ask a registrar.`], reads };
  const suffix = compact(reads).slice(d.identity.length);
  const exact = same.filter((v) => suffixSuits(v, suffix));
  const pool = exact.length ? exact : same;
  const messages: string[] = [];
  for (const [facet, want] of Object.entries(choices) as [Facet, string][]) {
    if (!want) continue;
    // If the letters at the end aren't as expected, they can't tell us about these.
    if (!exact.length && ['steering', 'overdrive', 'gearbox'].includes(facet)) continue;
    const says = uniq(pool.flatMap((v) => v.facets[facet] ?? []));
    if (!says.length || says.includes(want)) continue;
    messages.push(`${FACETS[facet]}: you chose ${lower(want)}, but this number means ${list(says.map(lower), 'or')}.`);
    if (facet === 'overdrive' && want.startsWith('Fitted')) messages.push('Overdrive was often added later without changing the plate.');
  }
  if (!exact.length && d.kind !== 'vin') {
    messages.push(suffix ? `We wouldn’t expect “${suffix}” at the end of this number.` : `We’d expect ${list(uniq(same.map((v) => v.suffix)), 'or')} at the end of this number.`);
  }
  return { verdict: messages.length ? 'differs' : 'fits', messages, reads };
}

const lower = (s: string) => (/^(UK|USA|Aus|Cal|Can)/.test(s) ? s : s[0].toLowerCase() + s.slice(1));

function matches(v: Variant, identity: string, isVin: boolean): boolean {
  const serial = Number(/\d+$/.exec(isVin ? identity.slice(-6) : identity)?.[0]);
  if (serial < v.from || serial > v.to) return false;
  if (!isVin) return identity.replace(/^I(?=CTC)/, '').replace(/\d+$/, '') === v.prefix;
  return v.prefix === (v.form === 'vin17' ? identity.slice(0, -6).replace(/^(.{8})./, '$1#') : identity.slice(0, -6));
}

function suffixSuits(v: Variant, suffix: string): boolean {
  if (v.form !== 'wedge') return v.suffix === suffix;
  // Wedge letters come in any order, with extras that don't affect the choices here.
  const key = (s: string) => [...s].filter((c) => 'ULA'.includes(c) || (c === 'F' && v.facets.gearbox && !v.suffix.includes('A') && v.prefix !== 'TCN' && v.prefix !== 'TCV' && v.prefix !== 'ACN')).sort().join('');
  return key(v.suffix) === key(suffix);
}

/** Every number shape the generator knows, for tests. */
export function samples(): { model: string; number: string; choices: Choices }[] {
  return MODELS.flatMap((model) => VARIANTS.get(model)!.map((v) => {
    let number = `${v.prefix}${v.from}${v.suffix ? ` ${v.suffix}` : ''}`;
    if (v.form === 'vin17') number = number.replace('#', checkDigit(number.replace('#', '0')));
    const choices = Object.fromEntries(Object.entries(v.facets).flatMap(([f, x]) => (x ? [[f, x[0]]] : []))) as Choices;
    return { model, number, choices };
  }));
}
