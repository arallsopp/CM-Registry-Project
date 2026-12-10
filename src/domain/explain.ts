/** Why the decoder says what it says, and where each part came from. */
import type { Decoded } from './commission';
import { DORETTI, SERIES, VIN_BLOCKS } from './series';

export interface Source { name: string; url: string }
export interface Step {
  text: string;
  sources: Source[];
  /** Set when no source says this outright. */
  basis?: 'general' | 'worked';
}

const S = {
  rimmer: { name: 'Rimmer Bros TR2 to TR5 catalogue', url: 'https://rimmerbros.com/images/PDFs/TR2-5_Part1.pdf' },
  rimmer6: { name: 'Rimmer Bros TR6 page', url: 'https://rimmerbros.com/c/Triumph-TR6-Vehicle-Information' },
  moss: { name: 'Moss Motors', url: 'https://mossmotors.com/tr6-vin' },
  vtr3: { name: 'Vintage Triumph Register, TR3', url: 'https://vintagetriumphregister.org/tr3/' },
  vtr4: { name: 'Vintage Triumph Register, TR4', url: 'https://vintagetriumphregister.org/tr4/' },
  vtr4a: { name: 'Vintage Triumph Register, TR4A', url: 'https://vintagetriumphregister.org/tr4a/' },
  italia: { name: 'Adrian Sinnott’s Italia history', url: 'http://www.adriansinnott.com/italia/italiahistory.html' },
  vtrItalia: { name: 'Vintage Triumph Register, Italia', url: 'https://vintagetriumphregister.org/italia/' },
  veloce: { name: 'VeloceToday', url: 'https://velocetoday.com/italias-triumph/' },
  doretti: { name: 'Doretti Cars and Owners', url: 'https://www.doretti.co.uk/gallery.htm' },
  swallow: { name: 'Wolverhampton History', url: 'http://www.historywebsite.co.uk/Museum/Transport/Cars/Swallow.htm' },
  wedge: { name: 'Triumph Wedge Owners Association', url: 'https://triumphwedgeowners.org/vin-numbers-decoded/' },
} satisfies Record<string, Source>;

function rangeSources(prefix: string, model: string, from: number): Source[] {
  if (prefix === 'TS') return from === 82348 ? [S.vtr3] : from === 8637 ? [S.rimmer, S.vtr3] : [S.rimmer];
  if (prefix === 'CT') return model === 'TR4A' ? [S.vtr4a] : from >= 28709 ? [S.vtr4] : [S.rimmer, S.vtr4];
  if (prefix === 'CTC') return [S.rimmer, S.vtr4a];
  if (prefix === 'ICTC') return [S.vtr4a];
  if (model === 'TR6') return prefix === 'CF' && from >= 12501 && from < 50001 ? [S.moss] : [S.rimmer6, S.moss];
  return [S.rimmer];
}

export function explain(d: Decoded): Step[] {
  if (d.kind === 'vin') return explainVin(d);
  if (d.kind === 'doretti') return explainDoretti(d);
  if (d.model === 'Italia') return explainItalia(d);
  const m = /^([A-Z]+)(\d+)$/.exec(d.identity);
  const series = m && SERIES.find((s) => s.prefix === m[1]);
  if (!m || !series) return [];
  const serial = Number(m[2]);
  const suffix = d.canonical.slice(d.identity.length).trim();
  const range = series.ranges.find((r) => serial >= r.from && serial <= r.to);
  const wedge = series.kind === 'wedge';
  const steps: Step[] = [];
  const add = (text: string, sources: Source[], basis?: Step['basis']) => steps.push({ text, sources, basis });

  if (range) {
    add(`${series.prefix}${range.from} to ${series.prefix}${range.to} is listed as ${range.modelYear} model year ${range.model}, built ${range.built}. This is number ${serial}.`,
      wedge ? [S.wedge] : rangeSources(series.prefix, range.model, range.from));
  } else {
    add(`${series.prefix} is a known prefix, but no list we found includes number ${serial}.`, wedge ? [S.wedge] : rangeSources(series.prefix, series.ranges[0].model, series.ranges[0].from));
  }

  if (wedge) {
    add(`The prefix ${series.prefix} gives the factory${series.body ? ', body' : ''}${series.market ? ' and market' : ''}.`, [S.wedge]);
    const letters: Record<string, string> = {
      U: 'North American specification', L: 'left-hand drive outside North America', F: 'a 5-speed gearbox',
      A: 'an automatic gearbox', C: 'exhaust control', M: 'Canadian specification',
    };
    for (const l of suffix) if (letters[l]) add(`${l} at the end means ${letters[l]}.`, [S.wedge]);
    if (!/[UL]/.test(suffix) && !series.lhd) add('There’s no L or U at the end, so it’s right-hand drive.', [], 'worked');
  } else {
    const six = range?.model === 'TR6';
    const letterSource = six ? [S.rimmer6] : [S.vtr4a];
    const other = six || ['TR4', 'TR4A'].includes(range?.model ?? '') ? '' : ' Our source describes another model, and we’ve assumed this one is the same.';
    if (series.lhd) add(`${series.prefix} cars were built for North America, so they’re left-hand drive.`, [], 'general');
    else if (suffix.includes('L')) add(`L at the end means left-hand drive.${other}`, letterSource);
    else add(`There’s no L at the end, so it’s right-hand drive.${other}`, letterSource, 'worked');
    if (suffix.includes('O')) add(`O at the end means factory overdrive.${other}`, letterSource);
    if (suffix.includes('U')) add('U at the end means left-hand drive. We’ve taken it to mean US specification, as it only appears on later US cars.', [S.rimmer6], 'worked');
  }
  add(wedge ? 'The engine size comes from knowing the model. It isn’t in the number.' : 'The engine, factory and any market shown come from knowing the model. They aren’t in the number.', [], 'general');
  return steps;
}

function explainItalia(d: Decoded): Step[] {
  const ending = d.canonical.slice(d.identity.length).trim();
  const steps: Step[] = [];
  const add = (text: string, sources: Source[], basis?: Step['basis']) => steps.push({ text, sources, basis });
  if (d.identity.startsWith('TSF')) add('TSF501 to TSF530 were the last TR3B chassis with the 1991 cc engine, and they were used for Italias.', [S.vtrItalia, S.veloce]);
  else add(`TS is a TR3 number, as Italias were built on TR3 chassis. The first production Italia was TS51639${d.inRange ? '' : ', and no Italia we found is near this one'}.`, [S.vtrItalia]);
  if (ending.includes('C')) {
    add(`${ending.endsWith('OO') ? 'COO' : 'CO'} at the end means Triumph supplied only the chassis${ending.endsWith('OO') ? ', with overdrive' : ''}. We’ve taken that to mean an Italia, but a registrar should check.`, [S.italia], 'worked');
  } else if (ending.includes('O')) add('O at the end means factory overdrive, as on other TR3s.', [], 'general');
  if (ending.startsWith('L')) add('The L means left-hand drive.', [S.veloce]);
  else add('There’s no L, so we’ve assumed it’s right-hand drive.', [], 'worked');
  add('The body, engine and factory come from knowing the model. They aren’t in the number.', [], 'general');
  return steps;
}

function explainDoretti(d: Decoded): Step[] {
  return [
    {
      text: d.inRange ? `Dorettis are thought to be numbered ${DORETTI.from} to ${DORETTI.to}, as that matches the 276 built. Our sources don’t agree on the last one.`
        : `Dorettis are thought to be numbered ${DORETTI.from} to ${DORETTI.to}. Others exist, including prototypes and cars built from spare parts.`,
      sources: [S.doretti, S.swallow], basis: 'worked',
    },
    { text: 'Everything else comes from knowing it’s a Doretti. It isn’t in the number.', sources: [], basis: 'general' },
  ];
}

function explainVin(d: Decoded): Step[] {
  const c = d.canonical;
  const long = c.length === 17;
  const serial = Number(c.slice(-6));
  const block = VIN_BLOCKS.find((b) => serial >= b.from && serial <= b.to);
  const fact = (label: string) => (d.facts.find((f) => f.label === label)?.value ?? '');
  const [market, body, engine, steer, year, plant] = long ? [4, 5, 6, 7, 9, 10] : [2, 3, 4, 5, 6, 7];
  const steps: Step[] = [
    `${c[market]} is the market: ${fact('Market')}.`,
    `${c[body]} is the body: ${fact('Body').toLowerCase()}.`,
    `${c[engine]} is the engine: ${fact('Engine')}, so it’s a ${d.model}.`,
    `${c[steer]} is the steering and gearbox: ${fact('Steering').toLowerCase()}, ${fact('Gearbox').toLowerCase()}.`,
    `${c[year]} is the model year: ${fact('Model year')}.`,
    `${c[plant]} is the factory: ${fact('Factory')}.`,
  ].map((text) => ({ text, sources: [] }));
  if (long) {
    const wrong = d.notes.some((n) => n.startsWith('The check digit'));
    steps.push({ text: `${c[8]} is the check digit, worked out from the other characters. It ${wrong ? 'doesn’t agree' : 'agrees, so the number was very likely typed correctly'}.`, sources: [] });
  }
  steps.push({
    text: block ? `Numbers ${block.from} to ${block.to} were built ${block.built}. This is number ${serial}.` : `No list we found includes number ${serial}.`,
    sources: [],
  });
  // One source covers the lot, so cite it once.
  steps.at(-1)!.sources = [S.wedge];
  return steps;
}
