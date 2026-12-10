/** Claims and registrars' decisions. Nothing here saves anything. */
import type { Car, Claim, ClaimEvent, ClaimResult, Verdict } from './types';

const now = () => new Date().toISOString();

/* ---- Claims ---- */

const decisionOn = (log: ClaimEvent[] | undefined, claimAt: string) =>
  log?.find((e) => e.claimAt === claimAt);

function record(car: Car, result: ClaimResult, reason?: string, at = now()): Car {
  if (!car.claim) return car;
  const gone = result === 'withdrawn' || result === 'released';
  const event: ClaimEvent = { claimAt: car.claim.at, result, at, ...(reason ? { reason } : {}) };
  return {
    ...car,
    claim: gone ? null : { ...car.claim, status: result },
    claimLog: [...(car.claimLog ?? []).filter((e) => e.claimAt !== event.claimAt), event],
  };
}

export const claimCar = (car: Car, who: Pick<Claim, 'name' | 'memberNo' | 'contact'>): Car =>
  ({ ...car, publish: undefined, road: undefined, claim: { ...who, status: 'pending', at: now() }, claimLog: car.claimLog ?? [] });
export const withdrawClaim = (car: Car) => (car.claim?.status === 'pending' ? record(car, 'withdrawn') : car);
export const confirmClaim = (car: Car) => (car.claim?.status === 'pending' ? record(car, 'confirmed') : car);
export const rejectClaim = (car: Car, reason: string) => (car.claim?.status === 'pending' ? record(car, 'rejected', reason) : car);
export const undoDecision = (car: Car) => (car.claim && car.claim.status !== 'pending' ? record(car, 'pending') : car);
/** For a new owner. The old owner's details and choices are removed. */
export const releaseCar = (car: Car): Car =>
  (car.claim?.status === 'confirmed' ? { ...record(car, 'released'), publish: undefined, road: undefined, addedBy: '' } : car);

export const decidedAt = (car: Car) => (car.claim ? decisionOn(car.claimLog, car.claim.at)?.at : undefined);
export const rejectionReason = (car: Car) =>
  (car.claim?.status === 'rejected' ? decisionOn(car.claimLog, car.claim.at)?.reason ?? '' : '');

/* ---- Verdicts on a car ---- */

export const giveVerdict = (car: Car, result: 'genuine' | 'wrong', note: string, at = now()): Car =>
  ({ ...car, verdict: { result, note, at, commission: car.commission } });
export const undoVerdict = (car: Car): Car => ({ ...car, verdict: undefined });

/** The verdict on the number the car has now, if there is one. */
export const verdictOn = (car: Car): Verdict | null =>
  (car.verdict && car.verdict.result !== 'undone' && car.verdict.commission === car.commission ? car.verdict : null);

export type CarStatus = 'waiting' | 'accepted' | 'rejected';
/** A car goes back to waiting if its number changes, as the verdict was on the old one. */
export function carStatus(car: Car): CarStatus {
  const result = verdictOn(car)?.result;
  return result === 'genuine' ? 'accepted' : result === 'wrong' ? 'rejected' : 'waiting';
}

/** Whether a registrar has something to decide. A rejected car waits for the member instead. */
export const inQueue = (car: Car): boolean => {
  const status = carStatus(car);
  return status === 'waiting' || (status === 'accepted' && car.claim?.status === 'pending');
};

/** Also confirms the owner, if there's a claim waiting. Sharing a date shows the two were decided together. */
export function acceptCar(car: Car, note = ''): Car {
  const at = now();
  const accepted = giveVerdict(car, 'genuine', note, at);
  return car.claim?.status === 'pending' ? record(accepted, 'confirmed', undefined, at) : accepted;
}
/** The claim is left waiting, so it's still there when the member corrects the car. */
export const rejectCar = (car: Car, reason: string) => giveVerdict(car, 'wrong', reason);

/** Put a car back in the queue, along with its owner if they were confirmed at the same time. */
export function undoCar(car: Car): Car {
  const together = car.verdict?.result === 'genuine' && decidedAt(car) === car.verdict.at;
  return undoVerdict(together ? undoDecision(car) : car);
}
