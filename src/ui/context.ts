import { idbStore } from '../store/idb';
import type { Photo, RegisterStore } from '../store/types';

/** Tells other tabs when this one changes the register. A tab doesn't hear its own messages. */
const channel = new BroadcastChannel('tr-car-register');
export function onChange(listener: () => void): () => void {
  channel.addEventListener('message', listener);
  return () => channel.removeEventListener('message', listener);
}
const announce = <A extends unknown[]>(write: (...args: A) => Promise<void>) => async (...args: A) => {
  await write(...args);
  channel.postMessage('changed');
};

/** The one place that picks the storage backend. */
const backend: RegisterStore = idbStore();
export const store: RegisterStore = {
  ...backend,
  saveCar: announce(backend.saveCar),
  deleteCar: announce(backend.deleteCar),
  savePhoto: announce(backend.savePhoto),
  deletePhoto: announce(backend.deletePhoto),
  saveAll: announce(backend.saveAll),
};

/** Keep the photos on screen if they're the same ones, so refreshing doesn't make them flicker. */
export const samePhotos = (next: Photo[]) => (now: Photo[]) =>
  (now.length === next.length && now.every((p, i) => p.id === next[i].id) ? now : next);

export const go = (path: string) => { location.hash = path; };
export const errorText = (e: unknown) => (
  e instanceof DOMException && e.name === 'QuotaExceededError' ? 'There’s no room left on the register. Remove some photos and try again.'
  : e instanceof Error && e.message ? e.message : 'Something went wrong. Please try again.');
