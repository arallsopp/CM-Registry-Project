/** Claims, registrars' decisions, and how copies from different devices are put together. Nothing here saves anything. */
import type { Car, Claim, ClaimEvent, ClaimResult, Verdict } from './types';

const now = () => new Date().toISOString();

/* ---- Claims ---- */

/** The latest word on each claim. A withdrawal sits alongside a registrar's decision, as either can come first. */
function tidyLog(events: ClaimEvent[]): ClaimEvent[] {
  const latest = new Map<string, ClaimEvent>();
  for (const e of events) {
    const key = `${e.claimAt} ${e.result === 'withdrawn'}`;
    if (!latest.has(key) || e.at >= latest.get(key)!.at) latest.set(key, e);
  }
  return [...latest.values()].sort((a, b) => a.at.localeCompare(b.at));
}

const decisionOn = (log: ClaimEvent[] | undefined, claimAt: string) =>
  log?.find((e) => e.claimAt === claimAt && e.result !== 'withdrawn');

function record(car: Car, result: ClaimResult, reason?: string): Car {
  if (!car.claim) return car;
  const gone = result === 'withdrawn' || result === 'released';
  const event: ClaimEvent = { claimAt: car.claim.at, result, at: now(), ...(reason ? { reason } : {}) };
  return {
    ...car,
    claim: gone ? null : { ...car.claim, status: result },
    claimLog: tidyLog([...(car.claimLog ?? []), event]),
  };
}

export const claimCar = (car: Car, who: Pick<Claim, 'name' | 'memberNo' | 'contact'>): Car =>
  ({ ...car, claim: { ...who, status: 'pending', at: now() }, claimLog: car.claimLog ?? [] });
export const withdrawClaim = (car: Car) => (car.claim?.status === 'pending' ? record(car, 'withdrawn') : car);
export const confirmClaim = (car: Car) => (car.claim?.status === 'pending' ? record(car, 'confirmed') : car);
export const rejectClaim = (car: Car, reason: string) => (car.claim?.status === 'pending' ? record(car, 'rejected', reason) : car);
export const undoDecision = (car: Car) => (car.claim && car.claim.status !== 'pending' ? record(car, 'pending') : car);
/** For a new owner. The old owner's details are removed. */
export const releaseCar = (car: Car) => (car.claim?.status === 'confirmed' ? record(car, 'released') : car);

export const decidedAt = (car: Car) => (car.claim ? decisionOn(car.claimLog, car.claim.at)?.at : undefined);
export const rejectionReason = (car: Car) =>
  (car.claim?.status === 'rejected' ? decisionOn(car.claimLog, car.claim.at)?.reason ?? '' : '');

/**
 * Put together two copies of a car's claim. A confirmed claim stays until a registrar undoes or releases it.
 * Otherwise a withdrawal removes the claim it was for, and the latest claim is kept.
 */
export function mergeClaims(ours: Car, theirs: Car): { claim: Claim | null; claimLog?: ClaimEvent[]; leftOut: boolean } {
  const claimLog = ours.claimLog || theirs.claimLog ? tidyLog([...(theirs.claimLog ?? []), ...(ours.claimLog ?? [])]) : undefined;

  const standing = (mine: Car, other: Car): Claim[] => {
    const c = mine.claim;
    if (!c) return [];
    // Without a dated decision, as on older records, a decided copy outranks an undecided one.
    const twin = other.claim?.at === c.at ? other.claim.status : 'pending';
    const status = decisionOn(claimLog, c.at)?.result
      ?? (c.status === 'confirmed' || twin === 'confirmed' ? 'confirmed' : c.status === 'rejected' ? 'rejected' : twin);
    if (status === 'released' || status === 'withdrawn') return [];
    const withdrawn = claimLog?.some((e) => e.claimAt === c.at && e.result === 'withdrawn');
    // Older records don't log claims. On one of those, a newer copy with no claim means it was withdrawn or rejected.
    const dropped = !mine.claimLog && !other.claimLog && !other.claim && other.id === mine.id && other.updatedAt > mine.updatedAt;
    return status !== 'confirmed' && (withdrawn || dropped) ? [] : [{ ...c, status }];
  };

  const decided = (c: Claim) => decisionOn(claimLog, c.at)?.at ?? c.at;
  const [first, second] = [...standing(ours, theirs), ...standing(theirs, ours)].sort((a, b) =>
    Number(b.status === 'confirmed') - Number(a.status === 'confirmed')
    || (a.status === 'confirmed' ? decided(b).localeCompare(decided(a)) : b.at.localeCompare(a.at)));
  return { claim: first ?? null, claimLog, leftOut: !!second && second.at !== first.at && second.status !== 'rejected' };
}

/* ---- Verdicts on a number ---- */

export const giveVerdict = (car: Car, result: 'genuine' | 'wrong', note: string): Car =>
  ({ ...car, verdict: { result, note, at: now(), commission: car.commission } });
export const undoVerdict = (car: Car): Car =>
  ({ ...car, verdict: { result: 'undone', note: '', at: now(), commission: car.commission } });

/** The verdict on the number the car has now, if there is one. */
export const verdictOn = (car: Car): Verdict | null =>
  (car.verdict && car.verdict.result !== 'undone' && car.verdict.commission === car.commission ? car.verdict : null);

export function mergeVerdicts(commission: string, ours: Car, theirs: Car): Verdict | undefined {
  return [ours.verdict, theirs.verdict].flatMap((v) => (v?.commission === commission ? [v] : []))
    .sort((a, b) => b.at.localeCompare(a.at))[0];
}

/** Whether a registrar should look at a car's number. */
export const needsChecking = (car: Car, decodes: boolean): boolean => {
  const verdict = verdictOn(car);
  return verdict ? verdict.result === 'wrong' : !decodes;
};
