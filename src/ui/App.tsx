import { useEffect, useState } from 'preact/hooks';
import type { Viewer } from '../store/access';
import { About } from './About';
import { Lookup } from './Lookup';
import { CarPage } from './CarPage';
import { CarForm } from './CarForm';
import { Expect } from './Expect';
import { Menu } from './Menu';
import { MyCars } from './MyCars';
import { NotAllowed } from './NotAllowed';
import { Registrar } from './Registrar';
import { Review } from './Review';
import { go } from './context';
import { HOME, savedViewer, saveViewer, useViewer, ViewerContext } from './viewer';
import { Welcome } from './Welcome';
import { JoinNote, WhyRegister } from './WhyRegister';

const LOGO = 'https://www.tr-register.co.uk/images/logo_large.png';

const here = () => location.hash.replace(/^#/, '') || '/';

function Screen({ path }: { path: string }) {
  const [, page, arg] = path.split('?')[0].split('/');
  const params = new URLSearchParams(path.split('?')[1] ?? '');
  const { role } = useViewer();
  if (role !== 'registrar' && (page === 'registrar' || page === 'review')) return <NotAllowed who="registrars" />;
  if (role === 'visitor' && (page === 'add' || page === 'edit' || page === 'mine')) return <><NotAllowed who="members" /><JoinNote /></>;
  if (role === 'member' && page === 'mine') return <MyCars />;
  if (page === 'why') return <><WhyRegister heading="h1" />{role === 'visitor' && <JoinNote />}</>;
  if (page === 'car' && arg) return <CarPage key={arg} id={arg} />;
  if (page === 'edit' && arg) return <CarForm key={arg} id={arg} />;
  if (page === 'add') return <CarForm key={path} commission={params.get('n') ?? ''} registration={params.get('r') ?? ''} />;
  if (page === 'number') return <Expect key={path} params={params} />;
  if (page === 'about') return <About />;
  if (page === 'registrar') return <Registrar tab={arg ?? ''} params={params} />;
  if (page === 'review' && arg) return <Review key={arg} id={arg} />;
  return <Lookup key={path} initial={params.get('q') ?? ''} />;
}

export function App() {
  const [path, setPath] = useState(here);
  const [visit, setVisit] = useState(0);
  const [logoFailed, setLogoFailed] = useState(false);
  const [viewer, setViewer] = useState(savedViewer);
  useEffect(() => {
    const on = () => { setPath(here()); setVisit((n) => n + 1); window.scrollTo(0, 0); };
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  const page = path.split('?')[0].split('/')[1] ?? '';
  // Until someone says who they are, they can only read the pages that don't depend on it.
  const welcome = page === 'welcome' || (!viewer && !['about', 'number', 'why'].includes(page));
  const choose = (v: Viewer) => { saveViewer(v); setViewer(v); go(HOME[v.role]); };
  return (
    <ViewerContext.Provider value={viewer ?? { role: 'visitor' }}>
      <header class="top">
        <div class="wrap">
          <a class="brand" href="#/">
            {logoFailed ? 'TR Car Register' : <img src={LOGO} width={713} height={137} alt="TR Register Car Club" onError={() => setLogoFailed(true)} />}
          </a>
          <Menu page={page} chosen={!!viewer} />
        </div>
      </header>
      <div class="shade" />
      <main class="wrap">{/* A fresh key each time, so following a link to the same page starts it again. */}
        {viewer && !welcome && (
          <p class="viewing">
            Viewing as {viewer.role === 'member' ? `${viewer.name}, member ${viewer.memberNo}` : viewer.role === 'registrar' ? 'a registrar' : 'a non-member'}. <a href="#/welcome">Change</a>
          </p>
        )}
        {welcome ? <Welcome key={visit} current={viewer} onChoose={choose} /> : <Screen key={visit} path={path} />}</main>
      <footer class="foot">
        <div class="wrap">
          <p>Trial version, made by a member with guidance from Chris M. This is not an official service. It works like a shared register, but everything you add stays in this browser.</p>
          <p><a href="#/about">About this app</a></p>
        </div>
      </footer>
    </ViewerContext.Provider>
  );
}
