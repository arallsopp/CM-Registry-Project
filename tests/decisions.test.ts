import { describe, expect, it, vi } from 'vitest';
import { warnings } from '../src/domain/warnings';
import { acceptCar, carStatus, claimCar, confirmClaim, giveVerdict, inQueue, rejectCar, rejectClaim, rejectionReason, releaseCar, undoCar, undoDecision, verdictOn, withdrawClaim } from '../src/store/decisions';
import { carEmail } from '../src/store/email';
import type { Car, Claim } from '../src/store/types';

const base = (over: Partial<Car> = {}): Car => ({
  id: 'a', commission: 'CP2727 O', commissionTyped: 'CP2727 O', registration: '', engine: '', chassis: '',
  paintCode: '', trimCode: '', colour: 'Red', notes: '', claim: null, createdAt: '2026-01-01', updatedAt: '2026-01-01', ...over,
});
const who = { name: 'A Member', memberNo: '1234', contact: '' };
const oldClaim = (status: Claim['status']): Claim => ({ ...who, status, at: '2026-01-01' });

describe('claims', () => {
  it('can be confirmed, rejected or undone', () => {
    const claimed = claimCar(base(), who);
    expect(claimed.claim).toMatchObject({ name: 'A Member', memberNo: '1234', status: 'pending' });
    expect(confirmClaim(claimed).claim?.status).toBe('confirmed');
    expect(undoDecision(confirmClaim(claimed)).claim?.status).toBe('pending');
    const rejected = rejectClaim(claimed, 'The plate is unclear');
    expect(rejectionReason(rejected)).toBe('The plate is unclear');
    expect(rejectionReason(undoDecision(rejected))).toBe('');
  });
  it('can be withdrawn until a registrar decides', () => {
    const claimed = claimCar(base(), who);
    expect(withdrawClaim(claimed).claim).toBeNull();
    expect(withdrawClaim(confirmClaim(claimed)).claim?.status).toBe('confirmed');
  });
  it('a release removes the old owner’s details, and lets a new one claim', () => {
    const released = releaseCar(confirmClaim(claimCar(base(), who)));
    expect(JSON.stringify(released)).not.toContain('A Member');
    expect(claimCar(released, { ...who, name: 'New Owner' }).claim).toMatchObject({ name: 'New Owner', status: 'pending' });
  });
  it('can be decided on old records', () => {
    expect(undoDecision(base({ claim: oldClaim('confirmed') })).claim?.status).toBe('pending');
    expect(releaseCar(base({ claim: oldClaim('confirmed') })).claim).toBeNull();
    expect(confirmClaim(base({ claim: oldClaim('pending') })).claim?.status).toBe('confirmed');
  });
});

describe('accepting and rejecting', () => {
  const odd = base({ commission: 'CP99999', commissionTyped: 'CP99999' });
  it('queues cars until a registrar decides', () => {
    expect(inQueue(odd)).toBe(true);
    expect(inQueue(acceptCar(odd))).toBe(false);
    expect(inQueue(rejectCar(odd, 'No'))).toBe(false);
    expect(inQueue(undoCar(acceptCar(odd)))).toBe(true);
    expect(inQueue(claimCar(acceptCar(odd), who))).toBe(true);
    expect(carStatus({ ...acceptCar(odd), commission: 'CP2727 O' })).toBe('waiting');
  });
  it('accepting confirms a waiting owner, and undoing it undoes both', () => {
    const accepted = acceptCar(claimCar(odd, who));
    expect(accepted.claim?.status).toBe('confirmed');
    expect(undoCar(accepted).claim?.status).toBe('pending');
    // An owner confirmed earlier stays confirmed.
    vi.useFakeTimers({ toFake: ['Date'], now: Date.parse('2026-03-01') });
    const earlier = confirmClaim(claimCar(odd, who));
    vi.setSystemTime(Date.parse('2026-03-02'));
    expect(undoCar(acceptCar(earlier)).claim?.status).toBe('confirmed');
    vi.useRealTimers();
    expect(rejectCar(claimCar(odd, who), 'No').claim?.status).toBe('pending');
  });
  it('a rejected car that’s corrected goes back in the queue', () => {
    const rejected = rejectCar(odd, 'Wrong colour');
    expect(verdictOn(rejected)?.note).toBe('Wrong colour');
    expect(inQueue(undoCar(rejected))).toBe(true);
  });
  it('ignores verdicts undone on older records', () =>
    expect(carStatus(base({ verdict: { ...giveVerdict(base(), 'wrong', '').verdict!, result: 'undone' } }))).toBe('waiting'));
});

describe('emails', () => {
  const read = (link: string) => new URL(link).searchParams.get('body')!;
  it('describes the car and what was decided', () => {
    const body = read(carEmail(rejectCar(base({ registration: 'OVC 120G', notes: 'Red & white, 100% original' }), 'Photo please')));
    for (const text of ['1968 TR5 CP2727 O', 'Rejected', 'Photo please', 'OVC 120G', 'Red & white, 100% original']) expect(body).toContain(text);
  });
  it('only names the owner for registrars', () => {
    const car = claimCar(base(), who);
    expect(carEmail(car)).not.toMatch(/Member|1234/);
    expect(read(carEmail(car, true))).toContain('A Member, member 1234');
  });
  it('stays short enough for email apps', () => {
    const link = carEmail(base({ notes: '🚗\n'.repeat(900) }));
    expect(link.length).toBeLessThanOrEqual(1900);
    expect(read(link)).toMatch(/…$/);
  });
});

describe('warnings', () => {
  const numbers = (commission: string, commissionTyped = commission, registration = '') => warnings({ commission, commissionTyped, registration });
  it('has none for a good number', () => expect(numbers('CP2727 O')).toEqual([]));
  it('mentions numbers out of range, unreadable or corrected', () => {
    expect(numbers('CP99999').join()).toMatch(/outside/);
    expect(numbers('HELLO').join()).toMatch(/decode/);
    expect(numbers('CP2727 O', 'CP2727 0').join()).toMatch(/typed/);
  });
});
