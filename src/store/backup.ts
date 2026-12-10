import { mergeClaims, mergeVerdicts } from './decisions';
import { findDuplicate } from './register';
import type { Car, ClaimEvent, ClaimResult, Photo, RegisterStore, Verdict } from './types';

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
  return pack(cars, photos);
}

/** A register file holding one car and nothing about any other. */
export function exportCar(car: Car, photos: Photo[]): Promise<Blob> {
  // Why an earlier claim was turned down is nobody else's business.
  const claimLog = car.claimLog?.map(({ reason, ...e }) => (reason && e.claimAt === car.claim?.at ? { ...e, reason } : e));
  return pack([claimLog ? { ...car, claimLog } : car], photos.filter((p) => p.carId === car.id));
}

async function pack(cars: Car[], photos: Photo[]): Promise<Blob> {
  const out: Backup = {
    format: 'tr-car-register', version: 1, exportedAt: new Date().toISOString(), cars,
    photos: await Promise.all(photos.map(async ({ blob, ...p }) => ({ ...p, data: await toDataUrl(blob) }))),
  };
  return new Blob([JSON.stringify(out, null, 1)], { type: 'application/json' });
}

const TEXT = ['id', 'commission', 'commissionTyped', 'registration', 'engine', 'chassis', 'paintCode', 'trimCode', 'colour', 'notes', 'createdAt', 'updatedAt'] as const;

const BAD_DECISION = 'This file has a registrar’s decision we can’t read.';
const RESULTS: ClaimResult[] = ['confirmed', 'rejected', 'pending', 'released', 'withdrawn'];
const VERDICTS: Verdict['result'][] = ['genuine', 'wrong', 'undone'];

function checkEvent(x: unknown): ClaimEvent {
  const o = (x ?? {}) as ClaimEvent;
  if (typeof o.claimAt !== 'string' || typeof o.at !== 'string' || !RESULTS.includes(o.result)
    || (o.reason != null && typeof o.reason !== 'string')) throw new Error(BAD_DECISION);
  return { claimAt: o.claimAt, result: o.result, at: o.at, ...(o.reason ? { reason: o.reason } : {}) };
}

function checkVerdict(x: unknown): Verdict {
  const o = x as Verdict;
  if (![o.note, o.at, o.commission].every((s) => typeof s === 'string') || !VERDICTS.includes(o.result)) throw new Error(BAD_DECISION);
  return { result: o.result, note: o.note, at: o.at, commission: o.commission };
}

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
      status: c.status === 'confirmed' || c.status === 'rejected' ? c.status : 'pending',
    };
  }
  if (o.claimLog != null) {
    if (!Array.isArray(o.claimLog)) throw new Error(BAD_DECISION);
    car.claimLog = o.claimLog.map(checkEvent);
  }
  if (o.verdict != null) car.verdict = checkVerdict(o.verdict);
  return car;
}

export interface ImportResult { added: number; updated: number; unchanged: number; photos: number;
  /** Claims left out because the same car has another claim. Only set when there are some. */
  claimsLeftOut?: number }

/**
 * Merge a backup in. The whole file is checked first, so a bad file changes nothing.
 * The newer copy of a car supplies its details. Claims and registrars' decisions have their own dates,
 * so an edit on one device can't undo a decision made on another.
 */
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
    let merged = car;
    if (match) {
      const { leftOut, ...claims } = mergeClaims(match, car);
      if (leftOut) result.claimsLeftOut = (result.claimsLeftOut ?? 0) + 1;
      const newer = car.updatedAt > match.updatedAt;
      const details = newer ? { ...car, id: match.id, createdAt: match.createdAt } : match;
      merged = { ...details, ...claims, verdict: mergeVerdicts(details.commission, match, car) };
      const decisions = (c: Car) => JSON.stringify([c.claim, c.claimLog, c.verdict]);
      if (!newer && decisions(merged) === decisions(match)) { result.unchanged++; continue; }
      result.updated++;
    } else result.added++;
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
