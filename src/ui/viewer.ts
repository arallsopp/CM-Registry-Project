import { createContext } from 'preact';
import { useContext } from 'preact/hooks';
import type { Viewer } from '../store/access';

const KEY = 'tr-viewer';

/** Kept for each tab separately, so one can be a member while another is a registrar. */
export function savedViewer(): Viewer | null {
  try {
    const v = JSON.parse(sessionStorage.getItem(KEY) ?? 'null');
    if (v?.role === 'visitor' || v?.role === 'registrar') return { role: v.role };
    if (v?.role === 'member' && typeof v.name === 'string' && typeof v.memberNo === 'string' && v.memberNo) return { role: 'member', name: v.name, memberNo: v.memberNo };
  } catch { /* Ask again. */ }
  return null;
}
export function saveViewer(v: Viewer): void {
  try { sessionStorage.setItem(KEY, JSON.stringify(v)); } catch { /* They'll be asked again after a reload. */ }
}

export const HOME = { visitor: '/', member: '/mine', registrar: '/registrar' };

export const ViewerContext = createContext<Viewer>({ role: 'visitor' });
export const useViewer = () => useContext(ViewerContext);
