import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { idbStore } from '../src/store/idb';
import { findDuplicate, search, searchRegister } from '../src/store/register';
import type { Car } from '../src/store/types';

const car = (over: Partial<Car> = {}): Car => ({
  id: 'a', commission: 'CP2727 O', commissionTyped: 'CP2727 0', registration: 'OVC 120G', engine: 'CP2700E', chassis: '',
  paintCode: '32', trimCode: '11', colour: 'Red', notes: '', claim: null, createdAt: '2026-01-01', updatedAt: '2026-01-01', ...over,
});
beforeEach(() => { globalThis.indexedDB = new IDBFactory(); });

describe('search', () => {
  const cars = [car(), car({ id: 'b', commission: 'CC50001 L', registration: '', engine: '' })];
  it.each(['CP2727', 'cp 27270', 'CP2727 O', 'OVC12OG', '0vc 120g', 'cp27OOe'])('finds the car by %s', (q) =>
    expect(search(cars, q).map((c) => c.id)).toEqual(['a']));
  it('finds nothing for other numbers', () => {
    expect(search(cars, 'CP2728')).toEqual([]);
    expect(search(cars, '')).toEqual([]);
  });
  it('lets registrars search by owner, membership number, model or colour', () => {
    const owned = [car({ claim: { name: 'Pat Example', memberNo: '10001', contact: '', status: 'pending', at: '1' } }), car({ id: 'b', commission: 'CC50001 L', registration: '', engine: '', colour: 'Blue' })];
    const ids = (q: string) => searchRegister(owned, q).map((c) => c.id);
    expect(['pat', '10001', 'TR5 red', 'CP2727'].map(ids)).toEqual([['a'], ['a'], ['a'], ['a']]);
    expect(ids('TR6')).toEqual(['b']);
    expect(ids('pat blue')).toEqual([]);
  });
  it('treats a missing suffix as the same car', () => {
    expect(findDuplicate(cars, 'CP2727')?.id).toBe('a');
    expect(findDuplicate(cars, 'CP2727', 'a')).toBeNull();
  });
});

describe('storage', () => {
  it('deletes a car with its photos only', async () => {
    const s = idbStore();
    const photo = (id: string, carId: string) => ({ id, carId, blob: new Blob(['x'], { type: 'image/jpeg' }), addedAt: id });
    await s.saveAll([car(), car({ id: 'b' })], [photo('1', 'a'), photo('2', 'a'), photo('3', 'b')]);
    await s.deleteCar('a');
    expect((await s.cars()).map((c) => c.id)).toEqual(['b']);
    expect((await s.photos()).map((p) => p.id)).toEqual(['3']);
  });
});
