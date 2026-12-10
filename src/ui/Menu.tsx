import { useEffect, useRef, useState } from 'preact/hooks';
import type { Viewer } from '../store/access';
import { useViewer } from './viewer';

interface Link { label: string; href: string; pages: string[] }
const FIND: Link = { label: 'Find a car', href: '#/', pages: ['', 'car'] };
const ADD: Link = { label: 'Add a car', href: '#/add', pages: ['add'] };
const GUIDE: Link = { label: 'Number guide', href: '#/number', pages: ['number'] };
const ABOUT: Link = { label: 'About', href: '#/about', pages: ['about'] };
const WHY: Link = { label: 'Why register?', href: '#/why', pages: ['why'] };
const START: Link = { label: 'Start', href: '#/welcome', pages: ['', 'welcome'] };
const LINKS: Record<Viewer['role'], Link[]> = {
  visitor: [FIND, GUIDE, WHY, ABOUT],
  member: [{ label: 'My cars', href: '#/mine', pages: ['mine', 'edit'] }, FIND, ADD, GUIDE, ABOUT],
  registrar: [{ label: 'For registrars', href: '#/registrar', pages: ['registrar', 'review'] }, FIND, ADD, GUIDE, ABOUT],
};

/** A row of links on wide screens, and a button that opens a list on narrow ones. */
export function Menu({ page, chosen }: { page: string; chosen: boolean }) {
  const { role } = useViewer();
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); button.current?.focus(); } };
    const onPress = (e: Event) => { if (!(e.target as Element).closest('.top')) setOpen(false); };
    addEventListener('keydown', onKey);
    addEventListener('pointerdown', onPress);
    return () => { removeEventListener('keydown', onKey); removeEventListener('pointerdown', onPress); };
  }, [open]);

  return (
    <>
      <button ref={button} class="menu-button" aria-expanded={open} aria-controls="menu" onClick={() => setOpen(!open)}>
        <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true" stroke="currentColor" stroke-width="2.5">
          {open ? <path d="M3 3l14 14M17 3L3 17" /> : <path d="M1 4h18M1 10h18M1 16h18" />}
        </svg>
        Menu
      </button>
      <nav id="menu" class={open ? 'open' : ''} aria-label="Main">
        {(chosen ? LINKS[role] : [START, GUIDE, WHY, ABOUT]).map((l) => (
          <a key={l.href} href={l.href} aria-current={l.pages.includes(page) ? 'page' : undefined} onClick={() => setOpen(false)}>{l.label}</a>
        ))}
      </nav>
    </>
  );
}
