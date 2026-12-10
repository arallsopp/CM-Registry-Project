import { compact, DIGITS, resolveAll } from './confusables';
import { checkDigit, readCommission, type Decoded } from './commission';
import { VIN_BLOCKS } from './series';

export interface NearMiss { problem: string; suggestions: Decoded[] }

const SIX = Array<string>(6).fill(DIGITS);
const MAX_EDITS = 3;

/** Explain a VIN that has characters missing, added or wrong, and suggest what it may have been. */
export function readNearMiss(input: string): NearMiss | null {
  const typed = compact(input);
  const long = /^(5|S)A/.test(typed);
  if (typed.length < 12 || typed.length > 19 || !(long || /^T?P[A-Z]/.test(typed)) || readCommission(input).best) return null;

  const want = long ? 17 : 14;
  const off = typed.length - want;
  const count = (n: number) => `${n} ${n === 1 ? 'character' : 'characters'}`;
  const problem =
    off < 0 ? `This looks like a VIN, but it has ${count(typed.length)} and should have ${want}.`
    : off > 0 ? `This looks like a VIN, but it has ${count(typed.length)} and should have only ${want}.`
    : 'This looks like a VIN, but some of its characters aren’t codes Triumph used in those positions.';

  const serial = resolveAll(typed.slice(-6), SIX)?.text;
  const block = VIN_BLOCKS.find((b) => Number(serial) >= b.from && Number(serial) <= b.to);
  if (!serial || !block || (long && block.plant !== 'A')) {
    return { problem: `${problem} The last six should be the serial number, all digits.`, suggestions: [] };
  }

  // The serial tells us the year and factory, so only the other codes need guessing.
  const late = Number(serial) >= 402001;
  const head = typed.slice(0, -6);
  const scored: { vin: string; score: number }[] = [];
  const consider = (candidate: string, unlikely: boolean) => {
    const edits = distance(head, candidate);
    if (edits <= MAX_EDITS) scored.push({ vin: candidate + serial, score: edits + (unlikely ? 0.5 : 0) });
  };
  if (long) {
    for (const market of 'VZL') for (const body of '45') for (const engine of '15') for (const steer of '48') {
      const front = `SATP${market}${body}${engine}${steer}`;
      const back = `${late ? 'B' : 'A'}A`;
      consider(front + checkDigit(`${front}0${back}${serial}`) + back, false);
    }
  } else {
    for (const market of 'AKVZLJ') for (const body of 'ED') for (const engine of 'JV') for (const steer of '3478') {
      const lhd = steer === '4' || steer === '8';
      if ('VZL'.includes(market) ? !lhd : market === 'K' && lhd) continue;
      const year = late && 'VZL'.includes(market) ? 'B' : 'A';
      consider(`TP${market}${body}${engine}${steer}${year}${block.plant}`, market === 'J' || (engine === 'V' && 'AK'.includes(market)));
    }
  }
  scored.sort((a, b) => a.score - b.score);
  const suggestions = scored.filter((s) => s.score <= scored[0].score + 0.5).slice(0, 3)
    .flatMap((s) => readCommission(s.vin).best ?? []);
  return { problem, suggestions };
}

/** How many single-character insertions, deletions or changes turn one string into the other. */
function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    row = next;
  }
  return row[b.length];
}
