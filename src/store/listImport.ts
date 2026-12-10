/** Turns a checked spreadsheet into cars for the register. Nothing here saves anything. */
import { readCommission } from '../domain/commission';
import type { Extras, RowCheck } from '../domain/listCheck';
import { newId } from '../id';
import { acceptCar, claimCar } from './decisions';
import { identityOf } from './register';
import type { Car } from './types';

export interface ListImport {
  /** Cars with nothing wrong, accepted as a registrar's own records. */
  accepted: Car[];
  /** Cars with something to look at first. */
  waiting: Car[];
  noNumber: number;
  /** Rows for a car that's already on the register, or earlier in the list. */
  repeats: number;
}

export function planImport(name: string, rows: string[][], extras: Extras, checks: RowCheck[], fixes: ReadonlyMap<number, string>, cars: Car[]): ListImport {
  const plan: ListImport = { accepted: [], waiting: [], noNumber: 0, repeats: 0 };
  const seen = new Set(cars.map((c) => identityOf(c.commission)));
  const now = new Date().toISOString();
  for (const check of checks) {
    const cell = (k: keyof Extras) => (extras[k] < 0 ? '' : (rows[check.index][extras[k]] ?? '').trim());
    if (!check.typed) { plan.noNumber++; continue; }
    const fix = fixes.get(check.index);
    const number = fix ?? check.number;
    const commission = readCommission(number).best?.canonical ?? number.toUpperCase();
    const identity = identityOf(commission);
    if (seen.has(identity)) { plan.repeats++; continue; }
    seen.add(identity);

    const issues = check.issues.filter((i) => !(fix !== undefined && (i.kind === 'typo' || i.kind === 'unreadable')));
    let car: Car = {
      id: newId(), commission, commissionTyped: check.typed,
      registration: cell('registration').toUpperCase(), engine: cell('engine').toUpperCase(), chassis: '',
      paintCode: '', trimCode: '', colour: cell('colour'),
      notes: [`Imported from ${name}, row ${check.index + 1}.`, check.recorded && `Recorded as ${check.recorded}.`, ...issues.map((i) => i.message)].filter(Boolean).join(' '),
      claim: null, claimLog: [], addedBy: '', createdAt: now, updatedAt: now,
    };
    const owner = cell('owner');
    const memberNo = cell('memberNo');
    if (owner || memberNo) car = claimCar(car, { name: owner || 'Name not given', memberNo, contact: '' });
    if (issues.length) plan.waiting.push(car); else plan.accepted.push(acceptCar(car));
  }
  return plan;
}
