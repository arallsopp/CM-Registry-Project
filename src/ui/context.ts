import { idbStore } from '../store/idb';
import type { RegisterStore } from '../store/types';

/** The one place that picks the storage backend. */
export const store: RegisterStore = idbStore();

export const go = (path: string) => { location.hash = path; };
export const errorText = (e: unknown) => (
  e instanceof DOMException && e.name === 'QuotaExceededError' ? 'This device has run out of space for the register. Remove some photos and try again.'
  : e instanceof Error && e.message ? e.message : 'Something went wrong. Please try again.');
