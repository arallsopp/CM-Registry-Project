import { describe, expect, it } from 'vitest';
import { accessTo, findCars, isClaimant, visibleCars, type Viewer } from '../src/store/access';
import { acceptCar, claimCar, confirmClaim, rejectClaim, releaseCar } from '../src/store/decisions';
import type { Car } from '../src/store/types';

const who = { name: 'Pat', memberNo: '1234', contact: '' };
const pat: Viewer = { role: 'member', name: 'Pat', memberNo: '1234' };
const sam: Viewer = { role: 'member', name: 'Sam', memberNo: '99' };
const visitor: Viewer = { role: 'visitor' };
const registrar: Viewer = { role: 'registrar' };
const base = (over: Partial<Car> = {}): Car => ({
  id: 'a', commission: 'CP2727 O', commissionTyped: 'CP2727 O', registration: 'OVC 120G', engine: '', chassis: '',
  paintCode: '', trimCode: '', colour: '', notes: '', claim: null, claimLog: [], addedBy: '', createdAt: '1', updatedAt: '1', ...over,
});
const everyone = (c: Car) => [visitor, pat, sam, registrar].map((v) => accessTo(c, v));

describe('who sees a car', () => {
  it('is only the owner and registrars, unless it’s published', () => {
    const owned = acceptCar(claimCar(base({ addedBy: '1234' }), who));
    expect(everyone(owned)).toEqual(['known', 'full', 'known', 'full']);
    expect(everyone({ ...owned, publish: true })).toEqual(['known', 'full', 'published', 'full']);
  });
  it('publishes only accepted cars with a confirmed owner', () => {
    const waiting = { ...claimCar(base({ addedBy: '1234' }), who), publish: true };
    expect(accessTo(waiting, sam)).toBe('known');
    expect(accessTo(confirmClaim(waiting), sam)).toBe('known');
    expect(accessTo(acceptCar(base({ publish: true })), sam)).toBe('known');
  });
  it('doesn’t let a claim reveal a car someone else added', () => {
    const claimed = claimCar(base(), who);
    expect(accessTo(claimed, pat)).toBe('known');
    expect(isClaimant(claimed, pat)).toBe(true);
    expect(accessTo(confirmClaim(claimed), pat)).toBe('full');
    expect(accessTo(rejectClaim(claimCar(base({ addedBy: '1234' }), who), 'No'), pat)).toBe('known');
  });
  it('matches membership numbers however they’re typed, but never blank ones', () => {
    expect(isClaimant(claimCar(base(), { ...who, memberNo: ' ab-12 ' }), { ...pat, memberNo: 'AB12' })).toBe(true);
    expect(isClaimant(claimCar(base(), { ...who, memberNo: '' }), { ...pat, memberNo: '-' })).toBe(false);
  });
  it('a new owner doesn’t inherit the last one’s choices', () => {
    const released = releaseCar(acceptCar({ ...claimCar(base({ addedBy: '1234' }), who), publish: true, road: { status: 'sorn', at: '1' } }));
    expect(released).toMatchObject({ publish: undefined, road: undefined, addedBy: '' });
    expect(accessTo(released, pat)).toBe('known');
  });
});

describe('finding cars', () => {
  const cars = [base(), { ...acceptCar(claimCar(base({ id: 'b', commission: 'CC50001 L', registration: '' }), who)), publish: true }];
  it('needs a whole number for a car that isn’t published', () => {
    expect(findCars(cars, 'CP27', visitor)).toEqual([]);
    expect(findCars(cars, 'ovc12og', visitor)).toHaveLength(1);
    expect(findCars(cars, 'CC500', sam)).toHaveLength(1);
    expect(findCars(cars, 'CP27', registrar)).toHaveLength(1);
  });
  it('lists only what each person can see', () =>
    expect([visitor, sam, registrar].map((v) => visibleCars(cars, v).length)).toEqual([0, 1, 2]));
});
