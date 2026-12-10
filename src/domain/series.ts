/**
 * Commission-number ranges. Sources:
 *   [R]  Rimmer Bros TR2-5 catalogue, "Vehicle identification", and TR6 vehicle information page
 *   [M]  Moss Motors TR250/TR6 vehicle identification
 *   [V]  Vintage Triumph Register model pages
 *   [W]  triumphwedgeowners.org, "VIN numbers decoded"
 *   [I]  Italias: adriansinnott.com/italia, the Vintage Triumph Register and auction listings
 *   [D]  Dorettis: doretti.co.uk and historywebsite.co.uk
 * Where they disagree the range carries a `note`, which the app shows to the user.
 */
export interface Range {
  from: number;
  to: number;
  model: string;
  modelYear: string;
  built: string;
  note?: string;
}
export interface Series {
  prefix: string;
  kind: 'classic' | 'wedge';
  ranges: Range[];
  /** Market or steering implied by the prefix alone. */
  market?: string;
  lhd?: boolean;
  body?: string;
  engine: string;
  factory: string;
  /** TR6 only: a U suffix is expected. */
  usSuffix?: boolean;
}

const r = (from: number, to: number, model: string, modelYear: string, built: string, note?: string): Range =>
  ({ from, to, model, modelYear, built, note });

const FOUR = '4-cylinder, twin carburettors';
const SIX_PI = '2498 cc straight six, Lucas petrol injection';
const SIX_CARB = '2498 cc straight six, twin carburettors';
const NA = 'North America';
const TR3A_END = 'Sources differ on the last TR3A: TS82347 (Rimmer) or TS83572 (Vintage Triumph Register).';
const CF74 = 'Sources differ on where the 1973, 1974 and 1975 model years divide. Check the build date.';

const trA = (body: string) => [
  r(50001, 64147, 'TR4A', '1965', '1965', body),
  r(64148, 75171, 'TR4A', '1966', '1966', body),
  r(75172, 78687, 'TR4A', '1967', 'Jan–Jul 1967', body),
];

export const SERIES: Series[] = [
  {
    prefix: 'TS', kind: 'classic', engine: FOUR, factory: 'Canley, Coventry',
    ranges: [
      r(1, 305, 'TR2', '1954', 'Jul–Dec 1953'),
      r(306, 4001, 'TR2', '1954', 'Jan–Oct 1954'),
      r(4002, 5202, 'TR2', '1955', 'Oct–Dec 1954'),
      r(5203, 8636, 'TR2', '1955', 'Jan–Oct 1955'),
      r(8637, 9665, 'TR3', '1956', 'Oct–Dec 1955', 'TR2 and TR3 production meet here: sources put the changeover between TS8636 and TS8709.'),
      r(9666, 13045, 'TR3', '1956', 'Jan–Sep 1956'),
      r(13046, 14998, 'TR3', '1957', 'Sep–Dec 1956'),
      r(14999, 22013, 'TR3', '1957', 'Jan–Sep 1957'),
      r(22014, 25632, 'TR3A', '1958', 'Sep–Dec 1957'),
      r(25633, 41667, 'TR3A', '1958', '1958'),
      r(41668, 60000, 'TR3A', '1959', 'Jan–Oct 1959'),
      r(60001, 65123, 'TR3A', '1960', 'Oct–Dec 1959'),
      r(65124, 82029, 'TR3A', '1960', '1960'),
      r(82030, 82339, 'TR3A', '1961', '1961'),
      r(82340, 82347, 'TR3A', '1961', 'Jan 1962', TR3A_END),
      r(82348, 83572, 'TR3A', '1961', '1961–62', TR3A_END),
    ],
  },
  { prefix: 'TSF', kind: 'classic', engine: '1991 cc 4-cylinder, twin carburettors', factory: 'Canley, Coventry', market: NA,
    ranges: [r(1, 500, 'TR3B', '1962', 'Mar–Sep 1962')] }, // the rest are Italias
  { prefix: 'TCF', kind: 'classic', engine: '2138 cc 4-cylinder, twin carburettors', factory: 'Canley, Coventry', market: NA,
    ranges: [r(1, 2804, 'TR3B', '1962', 'May–Dec 1962')] },
  {
    prefix: 'CT', kind: 'classic', engine: FOUR, factory: 'Canley, Coventry',
    ranges: [
      r(1, 2648, 'TR4', '1962', 'Jul–Dec 1961'),
      r(2649, 18604, 'TR4', '1962', '1962'),
      r(18605, 28708, 'TR4', '1963', '1963'),
      r(28709, 40192, 'TR4', '1964', '1964'),
      r(40193, 40304, 'TR4', '1965', 'Jan 1965'),
      ...trA('A CT prefix in the TR4A range marks the solid rear axle car sold in the USA.'),
    ],
  },
  { prefix: 'CTC', kind: 'classic', engine: FOUR, factory: 'Canley, Coventry',
    ranges: trA('CTC marks independent rear suspension.') },
  { prefix: 'ICTC', kind: 'classic', engine: FOUR, factory: 'Assembled from a kit in Belgium',
    ranges: trA('CTC marks independent rear suspension.') },
  {
    prefix: 'CP', kind: 'classic', engine: SIX_PI, factory: 'Canley, Coventry',
    ranges: [
      r(1, 585, 'TR5', '1968', 'Aug–Dec 1967'),
      r(586, 3101, 'TR5', '1968', 'Jan–Sep 1968'),
      r(25001, 26998, 'TR6', '1969', 'Nov 1968–Dec 1969'),
      r(50001, 52785, 'TR6', '1970', 'Sep 1969–Dec 1970'),
      r(52786, 54584, 'TR6', '1971', 'Jan–Sep 1971'),
      r(75001, 77718, 'TR6', '1972', 'Sep 1971–Sep 1972'),
    ],
  },
  { prefix: 'CR', kind: 'classic', engine: SIX_PI, factory: 'Canley, Coventry',
    ranges: [
      r(1, 2911, 'TR6', '1973', 'Nov 1972–Oct 1973'),
      r(5001, 6630, 'TR6', '1974', 'Sep 1973–Dec 1974'),
      r(6631, 6701, 'TR6', '1975', 'Jan–Feb 1975'),
    ] },
  { prefix: 'CD', kind: 'classic', engine: SIX_CARB, factory: 'Canley, Coventry', market: NA, lhd: true,
    ranges: [
      r(1, 2684, 'TR250', '1968', 'Jul–Dec 1967'),
      r(2685, 8594, 'TR250', '1968', 'Jan–Sep 1968'),
    ] },
  { prefix: 'CC', kind: 'classic', engine: SIX_CARB, factory: 'Canley, Coventry', market: NA, lhd: true, usSuffix: true,
    ranges: [
      r(25001, 32142, 'TR6', '1969', 'Sep 1968–Dec 1969'),
      r(50001, 60902, 'TR6', '1970', 'Nov 1969–Dec 1970'),
      r(60903, 67893, 'TR6', '1971', 'Jan–Aug 1971'),
      r(75001, 85737, 'TR6', '1972', 'Aug 1971–Oct 1972'),
    ] },
  { prefix: 'CF', kind: 'classic', engine: SIX_CARB, factory: 'Canley, Coventry', market: NA, lhd: true, usSuffix: true,
    ranges: [
      r(1, 12500, 'TR6', '1973', 'from Sep 1972'),
      r(12501, 27000, 'TR6', '1974', '1973–74', CF74),
      r(27001, 39991, 'TR6', '1974½–1975', '1974–75', CF74),
      r(50001, 58328, 'TR6', '1976', 'Aug 1975–Jul 1976'),
    ] },

  // Wedges
  { prefix: 'ACL', kind: 'wedge', engine: '1998 cc 4-cylinder', factory: 'Speke, Liverpool', market: NA, lhd: true, body: 'Coupé',
    ranges: [r(1, 7248, 'TR7', '1975', 'Jan–Sep 1975'), r(10001, 34099, 'TR7', '1976', 'Sep 1975–Oct 1976')] },
  { prefix: 'ACG', kind: 'wedge', engine: '1998 cc 4-cylinder', factory: 'Speke, Liverpool', market: 'UK, Europe or Australia', body: 'Coupé',
    ranges: [
      r(1, 4688, 'TR7', '1976', 'Jun 1975–Oct 1976'),
      r(10001, 23406, 'TR7', '1977', 'Oct 1976–Jun 1977'),
      r(25001, 27053, 'TR7', '1977', 'Jun–Aug 1977'),
      r(35001, 37661, 'TR7', '1978', 'Aug 1977–May 1978'),
    ] },
  { prefix: 'ACW', kind: 'wedge', engine: '1998 cc 4-cylinder', factory: 'Speke, Liverpool', market: NA, lhd: true, body: 'Coupé',
    ranges: [
      r(1, 17115, 'TR7', '1977', 'Sep 1976–May 1977'),
      r(30001, 33051, 'TR7', '1978', 'from Jun 1977'),
      r(40001, 44328, 'TR7', '1978', 'Aug 1977–May 1978'),
    ] },
  { prefix: 'ACH', kind: 'wedge', engine: '1998 cc 16-valve 4-cylinder', factory: 'Speke, Liverpool', body: 'Coupé',
    ranges: [r(1, 700, 'TR7 Sprint', '1977', 'Feb–Oct 1977', 'Very rare: about 60 TR7 Sprints were built. Ask a registrar to check it.')] },
  { prefix: 'ACN', kind: 'wedge', engine: '3528 cc V8', factory: 'Speke, Liverpool', market: NA, lhd: true, body: 'Coupé',
    ranges: [r(1, 116, 'TR8', '1977–78', 'Feb–Oct 1977', 'Pilot-production TR8: about 150 were built. Ask a registrar to check it.')] },
  { prefix: 'ACT', kind: 'wedge', engine: '1998 cc 4-cylinder', factory: 'Speke, Liverpool', market: NA, lhd: true, body: 'Convertible',
    ranges: [r(1, 110, 'TR7', '1978', 'Apr–May 1978', 'Prototype convertible: about 10 were built. Ask a registrar to check it.')] },
  { prefix: 'TCG', kind: 'wedge', engine: '1998 cc 4-cylinder', factory: 'Canley, Coventry', market: 'UK, Europe or Australia', body: 'Coupé',
    ranges: [r(100001, 114122, 'TR7', '1979', 'Oct 1978–Oct 1979')] },
  { prefix: 'TCW', kind: 'wedge', engine: '1998 cc 4-cylinder', factory: 'Canley, Coventry', market: NA, lhd: true, body: 'Coupé',
    ranges: [r(100001, 115604, 'TR7', '1979', 'Oct 1978–Oct 1979')] },
  { prefix: 'TCN', kind: 'wedge', engine: '3528 cc V8', factory: 'Canley, Coventry', market: NA, lhd: true, body: 'Coupé',
    ranges: [r(150001, 150198, 'TR8', '1978', '1978'), r(160001, 160142, 'TR8', '1979', '1979')] },
  { prefix: 'TCT', kind: 'wedge', engine: '1998 cc 4-cylinder', factory: 'Canley, Coventry', market: NA, lhd: true, body: 'Convertible',
    ranges: [r(100001, 105825, 'TR7', '1979', 'Jan–Jun 1979'), r(110001, 115897, 'TR7', '1980', 'Jun–Oct 1979')] },
  { prefix: 'TCV', kind: 'wedge', engine: '3528 cc V8', factory: 'Canley, Coventry', market: NA, lhd: true, body: 'Convertible',
    ranges: [r(200001, 215080, 'TR8', '1979–80', 'from Oct 1979')] },
];

/**
 * Italias share the TR3's numbers, and it's the ending that tells them apart: see `readItalia`.
 * TS51639 was the first production car. The latest TS we've found is 79336, so this allows any TR3A after the first.
 */
export const ITALIA = [
  { prefix: 'TSF', digits: 3, from: 501, to: 530, built: '1962' },
  { prefix: 'TS', digits: 5, from: 51639, to: 83572, built: '' }, // taken from the TR3A's ranges
];
/** 276 were built. Sources agree it starts at 1000, and differ on the end. A few higher numbers exist, unexplained. */
export const DORETTI = { from: 1000, to: 1275 };

/** Serial blocks used by the VIN-era cars (TP… and SATP…). */
export const VIN_BLOCKS = [
  { from: 200001, to: 215080, plant: 'T', built: 'Oct 1979–Aug 1980' },
  { from: 400001, to: 401918, plant: 'A', built: 'Apr–Sep 1980' },
  { from: 402001, to: 402026, plant: 'T', built: 'May–Jun 1980' },
  { from: 402027, to: 405636, plant: 'A', built: 'Sep 1980–May 1981' },
  { from: 406001, to: 408534, plant: 'A', built: 'May–Oct 1981' },
];
