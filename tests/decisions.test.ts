import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { warnings } from '../src/domain/warnings';
import { exportBackup, exportCar, importBackup } from '../src/store/backup';
import { claimCar, confirmClaim, giveVerdict, needsChecking, rejectClaim, rejectionReason, releaseCar, undoDecision, undoVerdict, verdictOn, withdrawClaim } from '../src/store/decisions';
import { idbStore } from '../src/store/idb';
import type { Car, Claim, Photo } from '../src/store/types';

const base = (over: Partial<Car> = {}): Car => ({
  id: 'a', commission: 'CP2727 O', commissionTyped: 'CP2727 O', registration: '', engine: '', chassis: '',
  paintCode: '', trimCode: '', colour: 'Red', notes: '', claim: null, createdAt: '2026-01-01', updatedAt: '2026-01-01', ...over,
});
const who = { name: 'A Member', memberNo: '1', contact: 'a@example.com' };
const oldClaim = (status: Claim['status']): Claim => ({ ...who, status, at: '2026-01-01' });
const NEWER = '2026-06-01';

const file = (...cars: object[]) => JSON.stringify({ format: 'tr-car-register', version: 1, cars, photos: [] });
/** Load `theirs` on a device that has `ours`, and return the car it ends up with. */
async function load(ours: Car, theirs: object): Promise<Car> {
  globalThis.indexedDB = new IDBFactory();
  const s = idbStore();
  await s.saveCar(ours);
  await importBackup(s, file(theirs));
  return (await s.cars())[0];
}

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
  // Each look at the clock is a second later, so nothing depends on two things happening at once.
  let t = Date.parse('2026-03-01');
  vi.useFakeTimers({ toFake: ['Date'], now: t });
  const real = Date.prototype.toISOString;
  vi.spyOn(Date.prototype, 'toISOString').mockImplementation(function (this: Date) { vi.setSystemTime(t += 1000); return real.call(this); });
  return () => { vi.restoreAllMocks(); vi.useRealTimers(); };
});

describe('claims on import', () => {
  it('a member’s newer file can’t unconfirm or remove a confirmed claim', async () => {
    const claimed = claimCar(base(), who);
    const confirmed = confirmClaim(claimed);
    expect(await load(confirmed, { ...claimed, colour: 'Blue', updatedAt: NEWER })).toMatchObject({ colour: 'Blue', claim: { status: 'confirmed' } });
    expect(await load(confirmed, { ...withdrawClaim(claimed), updatedAt: NEWER })).toMatchObject({ claim: { status: 'confirmed', name: 'A Member' } });
    expect((await load(confirmed, { ...base(), claim: null, updatedAt: NEWER })).claim?.status).toBe('confirmed');
  });
  it('a decision reaches a member who has edited the car since, and keeps the edit', async () => {
    const claimed = claimCar(base(), who);
    const edited = { ...claimed, colour: 'Blue', updatedAt: NEWER };
    expect(await load(edited, confirmClaim(claimed))).toMatchObject({ colour: 'Blue', claim: { status: 'confirmed' } });
    const rejected = await load(edited, rejectClaim(claimed, 'The plate is unclear'));
    expect(rejected).toMatchObject({ colour: 'Blue', claim: { status: 'rejected' } });
    expect(rejectionReason(rejected)).toBe('The plate is unclear');
  });
  it('a rejection isn’t lost when the member’s pending copy is loaded again', async () => {
    const claimed = claimCar(base(), who);
    const after = await load(rejectClaim(claimed, 'No'), { ...claimed, updatedAt: NEWER });
    expect(rejectionReason(after)).toBe('No');
  });
  it('a withdrawal removes a pending or rejected claim, even under another id', async () => {
    const claimed = claimCar(base(), who);
    const gone = withdrawClaim(claimed);
    expect((await load(claimed, gone)).claim).toBeNull();
    expect((await load(rejectClaim(claimed, 'No'), gone)).claim).toBeNull();
    expect((await load(claimed, { ...gone, id: 'z' })).claim).toBeNull();
    expect((await load(gone, { ...claimed, updatedAt: NEWER })).claim).toBeNull();
  });
  it('undoing a decision carries across, and an old file doesn’t bring it back', async () => {
    const confirmed = confirmClaim(claimCar(base(), who));
    const undone = undoDecision(confirmed);
    expect((await load(confirmed, undone)).claim?.status).toBe('pending');
    expect((await load(undone, { ...confirmed, updatedAt: NEWER })).claim?.status).toBe('pending');
    const rejected = rejectClaim(undone, 'No');
    expect((await load(rejected, undoDecision(rejected))).claim?.status).toBe('pending');
  });
  it('a release removes the old owner for good, and lets a new one claim', async () => {
    const confirmed = confirmClaim(claimCar(base(), who));
    const released = releaseCar(confirmed);
    expect(JSON.stringify(released)).not.toContain('a@example.com');
    expect((await load(confirmed, released)).claim).toBeNull();
    expect((await load(released, { ...confirmed, updatedAt: NEWER })).claim).toBeNull();
    const next = rejectClaim(claimCar(released, { ...who, name: 'New Owner' }), 'Not yet');
    expect((await load(confirmed, next)).claim).toMatchObject({ name: 'New Owner', status: 'rejected' });
    expect((await load(next, { ...confirmed, updatedAt: NEWER })).claim?.name).toBe('New Owner');
  });
  it('a claim after a rejection is a fresh one', async () => {
    const rejected = rejectClaim(claimCar(base(), who), 'No');
    expect((await load(rejected, claimCar(rejected, who))).claim?.status).toBe('pending');
  });
  it('a claim isn’t lost because the registrar edited their unclaimed copy', async () => {
    const car = base({ claimLog: [] });
    expect((await load({ ...car, updatedAt: NEWER }, claimCar(car, who))).claim?.status).toBe('pending');
    expect((await load(base({ updatedAt: NEWER }), claimCar(base(), who))).claim?.status).toBe('pending');
  });
  it('someone else’s claim doesn’t replace a confirmed owner, and is reported', async () => {
    const s = idbStore();
    await s.saveCar(confirmClaim(claimCar(base(), who)));
    const r = await importBackup(s, file({ ...claimCar(base(), { ...who, name: 'B' }), id: 'z', updatedAt: NEWER }));
    expect(r.claimsLeftOut).toBe(1);
    expect((await s.cars())[0].claim).toMatchObject({ name: 'A Member', status: 'confirmed' });
  });
  it('loading the same file twice changes nothing the second time', async () => {
    const s = idbStore();
    const claimed = claimCar(base(), who);
    await s.saveCar(claimed);
    const text = file(giveVerdict(rejectClaim(claimed, 'No'), 'genuine', ''));
    expect(await importBackup(s, text)).toMatchObject({ updated: 1 });
    expect(await importBackup(s, text)).toMatchObject({ updated: 0, unchanged: 1 });
  });
});

describe('old records and files', () => {
  it('keeps a confirmation made before decisions were logged', async () => {
    const confirmed = base({ claim: oldClaim('confirmed') });
    const pending = base({ claim: oldClaim('pending'), updatedAt: NEWER });
    expect((await load(confirmed, pending)).claim?.status).toBe('confirmed');
    expect((await load(confirmed, base({ updatedAt: NEWER }))).claim?.status).toBe('confirmed');
    expect((await load(pending, confirmed)).claim?.status).toBe('confirmed');
  });
  it('still carries an old rejection or withdrawal', async () => {
    expect((await load(base({ claim: oldClaim('pending') }), base({ updatedAt: NEWER }))).claim).toBeNull();
    expect((await load(base({ updatedAt: NEWER }), base({ claim: oldClaim('pending') }))).claim).toBeNull();
  });
  it('can decide on old claims', () => {
    expect(undoDecision(base({ claim: oldClaim('confirmed') })).claim?.status).toBe('pending');
    expect(releaseCar(base({ claim: oldClaim('confirmed') })).claim).toBeNull();
    expect(confirmClaim(base({ claim: oldClaim('pending') })).claim?.status).toBe('confirmed');
  });
  it('loads a file without the new fields, or with them set to null', async () => {
    const s = idbStore();
    expect(await importBackup(s, file(base(), { ...base({ id: 'b', commission: 'CC50001 L' }), claimLog: null, verdict: null }))).toMatchObject({ added: 2 });
    expect((await s.cars()).map(verdictOn)).toEqual([null, null]);
  });
  it.each([
    ['a log that isn’t a list', { claimLog: 'x' }],
    ['an empty log entry', { claimLog: [null] }],
    ['an unknown decision', { claimLog: [{ claimAt: '1', at: '2', result: 'owned' }] }],
    ['a reason that isn’t text', { claimLog: [{ claimAt: '1', at: '2', result: 'rejected', reason: {} }] }],
    ['an unknown verdict', { verdict: { result: 'maybe', note: '', at: '1', commission: 'X' } }],
    ['a verdict without a note', { verdict: { result: 'genuine', at: '1', commission: 'X' } }],
    ['a verdict that isn’t a verdict', { verdict: 'genuine' }],
  ])('refuses %s, and saves nothing', async (_, bad) => {
    const s = idbStore();
    await expect(importBackup(s, file(base({ id: 'ok', commission: 'CC50001 L' }), { ...base(), ...bad }))).rejects.toThrow(/decision/);
    expect(await s.cars()).toEqual([]);
  });
});

describe('verdicts', () => {
  const odd = base({ commission: 'CP99999', commissionTyped: 'CP99999' });
  it('takes a genuine number off the list, and undoing puts it back', () => {
    expect(needsChecking(odd, false)).toBe(true);
    const genuine = giveVerdict(odd, 'genuine', 'Seen it');
    expect(needsChecking(genuine, false)).toBe(false);
    expect(needsChecking(undoVerdict(genuine), false)).toBe(true);
    expect(needsChecking(giveVerdict(base(), 'wrong', 'It’s CP2728'), true)).toBe(true);
  });
  it('stops applying when the number changes, here or in a newer file', async () => {
    const genuine = giveVerdict(odd, 'genuine', '');
    expect(verdictOn({ ...genuine, commission: 'CP2727 O' })).toBeNull();
    expect((await load(genuine, { ...odd, commission: 'CP2727 O', updatedAt: NEWER })).verdict).toBeUndefined();
    expect(verdictOn(await load({ ...odd, commission: 'CP2727 O', updatedAt: NEWER }, genuine))).toBeNull();
  });
  it('survives a newer file, reaches an edited copy, and can be undone elsewhere', async () => {
    const genuine = giveVerdict(odd, 'genuine', 'Seen it');
    expect(verdictOn(await load(genuine, { ...odd, updatedAt: NEWER }))?.note).toBe('Seen it');
    expect(verdictOn(await load({ ...odd, updatedAt: NEWER }, genuine))?.note).toBe('Seen it');
    expect(verdictOn(await load(genuine, undoVerdict(genuine)))).toBeNull();
    expect(verdictOn(await load(undoVerdict(genuine), { ...genuine, updatedAt: NEWER }))).toBeNull();
  });
});

describe('sending one car', () => {
  const photo = (id: string, carId: string): Photo => ({ id, carId, addedAt: id, blob: new Blob(['x'], { type: 'image/jpeg' }) });
  it('includes that car’s photos and claim, and nothing about any other', async () => {
    const text = await (await exportCar(claimCar(base(), who), [photo('1', 'a'), photo('2', 'other')])).text();
    const s = idbStore();
    expect(await importBackup(s, text)).toEqual({ added: 1, updated: 0, unchanged: 0, photos: 1 });
    expect(await s.cars()).toMatchObject([{ id: 'a', claim: { name: 'A Member', status: 'pending' } }]);
    expect(text).not.toContain('other');
  });
  it('leaves out why an earlier claim was rejected', async () => {
    const again = claimCar(rejectClaim(claimCar(base(), who), 'private reason'), { ...who, name: 'B' });
    expect(await (await exportCar(again, [])).text()).not.toContain('private reason');
    expect(await (await exportCar(rejectClaim(again, 'current reason'), [])).text()).toContain('current reason');
  });
  it('goes there and back', async () => {
    const member = idbStore();
    await member.saveAll([claimCar(base(), who)], [photo('1', 'a')]);
    const sent = await (await exportCar((await member.cars())[0], await member.photos('a'))).text();
    const memberDb = globalThis.indexedDB;

    globalThis.indexedDB = new IDBFactory();
    const registrar = idbStore();
    await registrar.saveCar(base({ id: 'r', commission: 'CP2727' }));
    await importBackup(registrar, sent);
    const [car] = await registrar.cars();
    expect(await registrar.photos(car.id)).toHaveLength(1);
    await registrar.saveCar(giveVerdict(confirmClaim(car), 'genuine', 'Fine'));
    const reply = await (await exportBackup(registrar)).text();

    globalThis.indexedDB = memberDb;
    await importBackup(member, reply);
    const cars = await member.cars();
    expect(cars).toMatchObject([{ id: 'a', claim: { status: 'confirmed' } }]);
    expect(await member.photos()).toHaveLength(1);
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
