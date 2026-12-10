import { identifyOther, readCommission } from './commission';
import { compact } from './confusables';
import { readNearMiss } from './nearMiss';
import { readRegistration } from './registration';

/** Anything about a car's numbers that a registrar should look twice at. */
export function warnings(car: { commission: string; commissionTyped: string; registration: string }): string[] {
  const { best } = readCommission(car.commission);
  const out = best ? [...best.warnings]
    : [identifyOther(car.commission) ?? readNearMiss(car.commission)?.problem ?? 'We can’t decode this number.'];
  if (compact(car.commissionTyped) !== compact(car.commission)) out.push(`“${car.commissionTyped}” was typed, and the app read it as ${car.commission}.`);
  for (const a of readCommission(car.commissionTyped).alternatives) {
    if (a.canonical !== car.commission) out.push(`It could also be ${a.canonical}, a ${a.model}. Check the last character on the plate.`);
  }
  const { suggestion } = readRegistration(car.registration);
  if (suggestion) out.push(`The numberplate might be ${suggestion}.`);
  return out;
}
