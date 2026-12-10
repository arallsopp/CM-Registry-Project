import { useEffect, useState } from 'preact/hooks';
import { About } from './About';
import { Lookup } from './Lookup';
import { CarPage } from './CarPage';
import { CarForm } from './CarForm';
import { Expect } from './Expect';
import { Menu } from './Menu';
import { Registrar } from './Registrar';
import { Review } from './Review';

const LOGO = 'https://www.tr-register.co.uk/images/logo_large.png';

const here = () => location.hash.replace(/^#/, '') || '/';

function Screen({ path }: { path: string }) {
  const [, page, arg] = path.split('?')[0].split('/');
  const params = new URLSearchParams(path.split('?')[1] ?? '');
  if (page === 'car' && arg) return <CarPage key={arg} id={arg} />;
  if (page === 'edit' && arg) return <CarForm key={arg} id={arg} />;
  if (page === 'add') return <CarForm key={path} commission={params.get('n') ?? ''} registration={params.get('r') ?? ''} />;
  if (page === 'number') return <Expect key={path} params={params} />;
  if (page === 'about') return <About />;
  if (page === 'check') return <Registrar tab="import" params={params} />; // its old address
  if (page === 'registrar') return <Registrar tab={arg ?? ''} params={params} />;
  if (page === 'review' && arg) return <Review key={arg} id={arg} />;
  return <Lookup key={path} initial={params.get('q') ?? ''} />;
}

export function App() {
  const [path, setPath] = useState(here);
  const [visit, setVisit] = useState(0);
  const [logoFailed, setLogoFailed] = useState(false);
  useEffect(() => {
    const on = () => { setPath(here()); setVisit((n) => n + 1); window.scrollTo(0, 0); };
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  return (
    <>
      <header class="top">
        <div class="wrap">
          <a class="brand" href="#/">
            {logoFailed ? 'TR Car Register' : <img src={LOGO} width={713} height={137} alt="TR Register Car Club" onError={() => setLogoFailed(true)} />}
          </a>
          <Menu page={path.split('?')[0].split('/')[1] ?? ''} />
        </div>
      </header>
      <div class="shade" />
      <main class="wrap">{/* A fresh key each time, so following a link to the same page starts it again. */}
        <Screen key={visit} path={path} /></main>
      <footer class="foot">
        <div class="wrap">
          <p>Trial version, made by a member with guidance from Chris M. This is not an official service. It works like a shared register, but everything you add stays in this browser.</p>
          <p><a href="#/about">About this app</a></p>
        </div>
      </footer>
    </>
  );
}
