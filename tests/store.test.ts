import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { exportBackup, importBackup } from '../src/store/backup';
import { idbStore } from '../src/store/idb';
import { findDuplicate, search } from '../src/store/register';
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

describe('register files', () => {
  it('round-trips to an empty device', async () => {
    const one = idbStore();
    const claim = { name: 'A', memberNo: '', contact: 'x', status: 'pending' as const, at: '2026' };
    await one.saveAll([car({ claim })], [{ id: 'p', carId: 'a', blob: new Blob([new Uint8Array([1, 2, 255])], { type: 'image/jpeg' }), addedAt: '1' }]);
    const text = await (await exportBackup(one)).text();
    globalThis.indexedDB = new IDBFactory();
    const two = idbStore();
    expect(await importBackup(two, text)).toEqual({ added: 1, updated: 0, unchanged: 0, photos: 1 });
    expect(await two.cars()).toEqual([car({ claim })]);
    expect(await importBackup(two, text)).toEqual({ added: 0, updated: 0, unchanged: 1, photos: 0 });
  });
  it('merges the same car recorded under two ids, keeping the newer', async () => {
    const s = idbStore();
    await s.saveCar(car());
    const file = { format: 'tr-car-register', version: 1, cars: [car({ id: 'z', commission: 'CP2727', colour: 'Blue', updatedAt: '2026-02-01' })], photos: [] };
    expect((await importBackup(s, JSON.stringify(file))).updated).toBe(1);
    expect(await s.cars()).toMatchObject([{ id: 'a', colour: 'Blue' }]);
  });
  it('carries a rejected claim across devices', async () => {
    const s = idbStore();
    await s.saveCar(car({ claim: { name: 'A', memberNo: '', contact: 'x', status: 'pending', at: '1' } }));
    const file = { format: 'tr-car-register', version: 1, cars: [car({ updatedAt: '2026-02-01' })], photos: [] };
    await importBackup(s, JSON.stringify(file));
    expect((await s.cars())[0].claim).toBeNull();
  });
  it('changes nothing if any part of the file is bad', async () => {
    const s = idbStore();
    const file = { format: 'tr-car-register', version: 1, cars: [car()], photos: [{ id: 'p', carId: 'a', addedAt: '1', data: 'data:text/html;base64,AAAA' }] };
    await expect(importBackup(s, JSON.stringify(file))).rejects.toThrow(/photo/);
    await expect(importBackup(s, 'nope')).rejects.toThrow();
    expect(await s.cars()).toEqual([]);
  });
});
