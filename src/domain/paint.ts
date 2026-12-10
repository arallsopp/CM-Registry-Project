/**
 * Codes from the commission plate. Sources: Rimmer Bros paint information (how codes are built),
 * Classic Car Hub (numeric codes), triumphwedgeowners.org (letter codes and trim).
 * A code that isn't listed still resolves to its colour family, so gaps show as "a blue" rather than a wrong name.
 */
export interface PaintReading { name: string; swatch: string; certain: boolean; note?: string }

const NUMERIC: Record<string, string> = {
  '11': 'Black', '17': 'Damson', '19': 'New White', '23': 'Sienna Brown', '25': 'Conifer Green', '26': 'Wedgwood Blue',
  '32': 'Signal Red', '34': 'Jasmine Yellow', '54': 'Saffron Yellow', '55': 'Laurel Green', '64': 'Mimosa Yellow',
  '65': 'Emerald Green', '66': 'Valencia Blue', '72': 'Pimento Red', '75': 'British Racing Green', '82': 'Carmine Red',
  '83': 'Maple Brown', '84': 'Topaz', '85': 'Java Green', '92': 'Magenta', '106': 'Mallard', '116': 'Ice Blue',
  '126': 'French Blue', '136': 'Delft Blue',
};
const LETTERED: Record<string, string> = {
  AAC: 'Maple', AAE: 'Russet Brown', CAA: 'Carmine Red', CAB: 'Pimento Red', CAD: 'Flamenco Red', EMC: 'Flamenco Red',
  CAE: 'Vermilion', CML: 'Vermilion', CCB: 'Monza Red', CMV: 'Monza Red', CCE: 'Richelieu Red', CCK: 'Bordeaux Red Metallic',
  CDE: 'Carnelian Red', CMP: 'Oporto Red Metallic', EAA: 'Topaz', FAA: 'Mimosa Yellow', FAB: 'Inca Yellow', FCB: 'Turmeric',
  GCC: 'Midas Gold', GCF: 'Pharaoh Gold', GMD: 'Cashmere Gold Metallic', HAA: 'British Racing Green', HDJ: 'British Racing Green',
  HAB: 'Java Green', HAE: 'Brooklands Green', HMM: 'Brooklands Green', HAD: 'Tara Green Metallic', HAF: 'Poseidon Green Metallic',
  HAG: 'Triton Green Metallic', HCH: 'Triton Green Metallic', JAA: 'French Blue', JAB: 'Delft Blue', JAE: 'Tahiti Blue',
  JMP: 'Tahiti Blue', JAF: 'Astral Blue Metallic', JMR: 'Astral Blue Metallic', JAG: 'Pageant Blue', JMA: 'Pageant Blue',
  JCG: 'Persian Aqua Metallic', JMW: 'Persian Aqua Metallic', JCJ: 'Cavalry Blue', LMK: 'Champagne Grey',
  MCA: 'Platinum Silver Metallic', MCB: 'Argent Silver Metallic', MME: 'Silver Leaf Metallic', NAB: 'New White',
  NAF: 'Leyland White', NMC: 'Leyland White', NCC: 'Aran Beige', NCF: 'Pendelican White', NCG: 'Porcelain White',
  NME: 'Ermine White', PAG: 'Black', PCF: 'Black (Maraschino)', PMA: 'Black',
};
/** The last digit of a numeric code gives the colour family. */
const FAMILY: Record<string, [string, string]> = {
  '1': ['black', '#1b1b1b'], '2': ['red', '#b3201f'], '3': ['brown', '#6d4327'], '4': ['yellow', '#e6bd2c'],
  '5': ['green', '#1f4d36'], '6': ['blue', '#2f5f9b'], '7': ['purple', '#5d2a4d'], '8': ['grey', '#83888b'], '9': ['white', '#f7f6f0'],
};
const LETTER_FAMILY: Record<string, [string, string]> = {
  P: FAMILY['1'], C: FAMILY['2'], A: FAMILY['3'], F: FAMILY['4'], H: FAMILY['5'], J: FAMILY['6'], K: FAMILY['7'],
  L: FAMILY['8'], N: FAMILY['9'], G: ['gold', '#a98a3d'], M: ['silver', '#b9bec0'], E: ['orange', '#d9702a'],
};

const clean = (code: string) => code.toUpperCase().replace(/[^A-Z0-9]/g, '');

/** Digits with a stray O, I or L are numeric codes; anything else mostly letters is a lettered code. */
function tidy(code: string): string {
  const c = clean(code);
  if (/^[0-9OIL]+$/.test(c) && /\d/.test(c)) return c.replace(/O/g, '0').replace(/[IL]/g, '1');
  return c;
}

export function readPaint(code: string): PaintReading | null {
  const c = tidy(code);
  if (/^\d{2,3}$/.test(c)) {
    const fam = FAMILY[c.at(-1)!];
    if (NUMERIC[c]) return { name: NUMERIC[c], swatch: fam[1], certain: true };
    return fam ? { name: `A ${fam[0]}`, swatch: fam[1], certain: false, note: `Code ${c} isn’t in our table yet, so this is the colour family only.` } : null;
  }
  if (/^[A-Z]{3}$/.test(c)) {
    const fam = LETTER_FAMILY[c[0]];
    if (LETTERED[c]) return { name: LETTERED[c], swatch: fam[1], certain: true };
    return fam ? { name: `A ${fam[0]}`, swatch: fam[1], certain: false, note: `Code ${c} isn’t in our table yet, so this is the colour family only.` } : null;
  }
  return null;
}

const TRIM_NUM: Record<string, string> = { '11': 'Black', '12': 'Matador Red', '13': 'Light Tan', '23': 'Sienna' };
const TRIM_LET: Record<string, string> = {
  PAA: 'Black', PMA: 'Black', AAA: 'Beige', RAA: 'Black with red check', RAB: 'Black with green check',
  RAG: 'Golden tan check', RAH: 'Navy blue check', AAM: 'Golden tan', AMG: 'Golden tan', JAJ: 'Navy blue',
  JMN: 'Navy blue', RAF: 'Grey stripe',
};
export function readTrim(code: string): string | null {
  const c = tidy(code);
  const m = /^([HC]?)(\d{2}|[A-Z]{3})$/.exec(c);
  if (!m) return null;
  const name = TRIM_NUM[m[2]] ?? TRIM_LET[m[2]];
  if (!name) return null;
  // Check and stripe trims are always fabric.
  if (/check|stripe/.test(name)) return `${name} cloth`;
  return `${name} ${m[1] === 'H' ? 'leather' : m[1] === 'C' ? 'cloth' : 'leathercloth'}`;
}
