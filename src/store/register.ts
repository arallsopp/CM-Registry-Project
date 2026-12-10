import { compact, fold } from '../domain/confusables';
import { readCommission } from '../domain/commission';
import type { Car } from './types';

/** What makes two records the same car. The option suffix is ignored. */
export const identityOf = (commission: string) => readCommission(commission).best?.identity ?? compact(commission);

/** Match any of the car's numbers, tolerating lookalike characters. Parts of numbers count unless `whole` is set. */
export function search(cars: Car[], query: string, whole = false): Car[] {
  const q = fold(query);
  if (q.length < 2) return [];
  const reading = readCommission(query);
  const ids = new Set([reading.best, ...reading.alternatives].flatMap((d) => (d ? [d.identity] : [])));
  const score = (c: Car) => {
    if (ids.has(identityOf(c.commission))) return 3;
    const fields = [c.commission, c.registration, c.engine, c.chassis].map(fold).filter(Boolean);
    if (fields.includes(q)) return 3;
    if (!whole && q.length >= 3 && fields.some((f) => f.includes(q))) return 1;
    return 0;
  };
  return cars.map((c) => [score(c), c] as const).filter(([s]) => s > 0).sort((a, b) => b[0] - a[0]).map(([, c]) => c);
}

/** For registrars: numbers as above, then every word anywhere in the car's other details or its owner's. */
export function searchRegister(cars: Car[], query: string): Car[] {
  const byNumber = search(cars, query);
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const found = new Set(byNumber);
  const byText = cars.filter((c) => {
    if (found.has(c)) return false;
    const text = [c.commission, c.registration, readCommission(c.commission).best?.model, c.colour, c.notes, c.claim?.name, c.claim?.memberNo, c.claim?.contact].join(' ').toLowerCase();
    return words.every((w) => text.includes(w));
  });
  return [...byNumber, ...byText];
}

export function findDuplicate(cars: Car[], commission: string, exceptId?: string): Car | null {
  const id = identityOf(commission);
  return cars.find((c) => c.id !== exceptId && identityOf(c.commission) === id) ?? null;
}
