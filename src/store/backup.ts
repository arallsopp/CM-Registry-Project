import { findDuplicate } from './register';
import type { Car, Photo, RegisterStore } from './types';

interface BackupPhoto { id: string; carId: string; addedAt: string; data: string }
interface Backup { format: 'tr-car-register'; version: 1; exportedAt: string; cars: Car[]; photos: BackupPhoto[] }

const toDataUrl = async (b: Blob) => {
  const bytes = new Uint8Array(await b.arrayBuffer());
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `data:${b.type};base64,${btoa(s)}`;
};
const fromDataUrl = (url: string): Blob => {
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(url);
  if (!m) throw new Error('A photo in this file is damaged or isn’t an image.');
  return new Blob([Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0))], { type: m[1] });
};

export async function exportBackup(store: RegisterStore): Promise<Blob> {
  const [cars, photos] = await Promise.all([store.cars(), store.photos()]);
  const out: Backup = {
    format: 'tr-car-register', version: 1, exportedAt: new Date().toISOString(), cars,
    photos: await Promise.all(photos.map(async ({ blob, ...p }) => ({ ...p, data: await toDataUrl(blob) }))),
  };
  return new Blob([JSON.stringify(out, null, 1)], { type: 'application/json' });
}

const TEXT = ['id', 'commission', 'commissionTyped', 'registration', 'engine', 'chassis', 'paintCode', 'trimCode', 'colour', 'notes', 'createdAt', 'updatedAt'] as const;

function checkCar(x: unknown): Car {
  const o = (x ?? {}) as Record<string, unknown>;
  for (const k of TEXT) if (typeof o[k] !== 'string') throw new Error('This file has a car record we can’t read.');
  if (!o.id || !o.commission) throw new Error('This file has a car without a commission number.');
  const car = Object.fromEntries(TEXT.map((k) => [k, o[k]])) as unknown as Car;
  car.claim = null;
  if (o.claim) {
    const c = o.claim as Record<string, unknown>;
    if (!['name', 'memberNo', 'contact', 'at'].every((k) => typeof c[k] === 'string')) throw new Error('This file has a claim we can’t read.');
    car.claim = {
      name: c.name as string, memberNo: c.memberNo as string, contact: c.contact as string, at: c.at as string,
      status: c.status === 'confirmed' ? 'confirmed' : 'pending',
    };
  }
  return car;
}

export interface ImportResult { added: number; updated: number; unchanged: number; photos: number }

/** Merge a backup in. The whole file is checked first, so a bad file changes nothing. */
export async function importBackup(store: RegisterStore, text: string): Promise<ImportResult> {
  let data: Partial<Backup>;
  try { data = JSON.parse(text); } catch { throw new Error('This isn’t a register file.'); }
  if (data?.format !== 'tr-car-register' || data.version !== 1 || !Array.isArray(data.cars) || !Array.isArray(data.photos)) {
    throw new Error('This isn’t a register file.');
  }
  const incoming = data.cars.map(checkCar);
  const mine = await store.cars();
  const result: ImportResult = { added: 0, updated: 0, unchanged: 0, photos: 0 };
  const localId = new Map<string, string>(); // the same car may have a different id on another device
  const current = new Map(mine.map((c) => [c.id, c]));
  const changed = new Map<string, Car>();
  for (const car of incoming) {
    const match = current.get(car.id) ?? findDuplicate([...current.values()], car.commission);
    localId.set(car.id, match?.id ?? car.id);
    if (match && match.updatedAt >= car.updatedAt) { result.unchanged++; continue; }
    const merged = match ? {
      ...car, id: match.id, createdAt: match.createdAt, // Same record: a missing claim means it was rejected or withdrawn. Separate records: don't lose ours.
      claim: match.id === car.id ? car.claim : car.claim ?? match.claim,
    } : car;
    if (match) result.updated++; else result.added++;
    current.set(merged.id, merged);
    changed.set(merged.id, merged);
  }
  const have = new Set((await store.photos()).map((p) => p.id));
  const photos: Photo[] = [];
  for (const p of data.photos) {
    if (typeof p?.id !== 'string' || typeof p.carId !== 'string' || typeof p.addedAt !== 'string' || typeof p.data !== 'string') {
      throw new Error('This file has a photo we can’t read.');
    }
    const carId = localId.get(p.carId);
    if (!carId || have.has(p.id)) continue;
    photos.push({ id: p.id, carId, addedAt: p.addedAt, blob: fromDataUrl(p.data) });
  }
  result.photos = photos.length;
  await store.saveAll([...changed.values()], photos);
  return result;
}
