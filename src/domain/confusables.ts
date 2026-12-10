/** Characters people mix up when reading a stamped plate or typing it in. */
const GROUPS = ['0OQD', '1IL', '2Z', '5S', '6G', '8B'];
const groupOf = new Map<string, string>();
for (const g of GROUPS) for (const c of g) groupOf.set(c, g);

export const DIGITS = '0123456789';

/** Resolve `char` to a member of `allowed`: exact if possible, otherwise the lookalike. */
export function resolve(char: string, allowed: string): { char: string; cost: 0 | 1 } | null {
  if (allowed.includes(char)) return { char, cost: 0 };
  for (const c of groupOf.get(char) ?? '') if (allowed.includes(c)) return { char: c, cost: 1 };
  return null;
}

/** Resolve a run of characters against one allowed-set per position. */
export function resolveAll(text: string, slots: string[]): { text: string; cost: number } | null {
  if (text.length !== slots.length) return null;
  let out = '';
  let cost = 0;
  for (let i = 0; i < slots.length; i++) {
    const r = resolve(text[i], slots[i]);
    if (!r) return null;
    out += r.char;
    cost += r.cost;
  }
  return { text: out, cost };
}

export const compact = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '');

/** Search key in which every lookalike collapses to one character. For matching only, never display. */
export const fold = (s: string) => [...compact(s)].map((c) => groupOf.get(c)?.[0] ?? c).join('');
