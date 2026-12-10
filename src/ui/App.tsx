import { useEffect, useState } from 'preact/hooks';
import { Lookup } from './Lookup';
import { CarPage } from './CarPage';
import { CarForm } from './CarForm';
import { Registrar } from './Registrar';

const here = () => location.hash.replace(/^#/, '') || '/';

function Screen({ path }: { path: string }) {
  const [, page, arg] = path.split('?')[0].split('/');
  const params = new URLSearchParams(path.split('?')[1] ?? '');
  if (page === 'car' && arg) return <CarPage key={arg} id={arg} />;
  if (page === 'edit' && arg) return <CarForm key={arg} id={arg} />;
  if (page === 'add') return <CarForm key={path} commission={params.get('n') ?? ''} registration={params.get('r') ?? ''} />;
  if (page === 'registrar') return <Registrar />;
  return <Lookup key={path} initial={params.get('q') ?? ''} />;
}

export function App() {
  const [path, setPath] = useState(here);
  useEffect(() => {
    const on = () => { setPath(here()); window.scrollTo(0, 0); };
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  return (
    <>
      <header class="top">
        <div class="wrap">
          <a class="brand" href="#/">TR Car Register</a>
          <nav>
            <a href="#/add">Add a car</a>
            <a href="#/registrar">Registrars</a>
          </nav>
        </div>
      </header>
      <main class="wrap"><Screen path={path} /></main>
      <footer class="wrap">
        Trial version. Records are saved on this device only and aren’t shared with other members yet.
        A member project, not an official TR Register service.
      </footer>
    </>
  );
}
