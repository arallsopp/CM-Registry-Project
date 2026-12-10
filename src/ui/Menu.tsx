import { useEffect, useRef, useState } from 'preact/hooks';

const LINKS: { label: string; href: string; pages: string[] }[] = [
  { label: 'Find a car', href: '#/', pages: ['', 'car'] },
  { label: 'Add a car', href: '#/add', pages: ['add'] },
  { label: 'Number guide', href: '#/number', pages: ['number'] },
  { label: 'Check a spreadsheet', href: '#/check', pages: ['check'] },
  { label: 'Registrars', href: '#/registrar', pages: ['registrar', 'review'] },
  { label: 'About', href: '#/about', pages: ['about'] },
];

/** A row of links on wide screens, and a button that opens a list on narrow ones. */
export function Menu({ page }: { page: string }) {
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
        {LINKS.map((l) => (
          <a key={l.href} href={l.href} aria-current={l.pages.includes(page) ? 'page' : undefined} onClick={() => setOpen(false)}>{l.label}</a>
        ))}
      </nav>
    </>
  );
}
