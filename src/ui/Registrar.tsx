import { useEffect, useState } from 'preact/hooks';
import { carStatus, inQueue } from '../store/decisions';
import { searchRegister } from '../store/register';
import type { Car } from '../store/types';
import { CarList } from './CarList';
import { errorText, store } from './context';
import { ListCheck } from './ListCheck';
import { useRefresh } from './useRefresh';
import { SignInNote } from './SignInNote';

const FILTERS = { all: 'All', waiting: 'Waiting', accepted: 'Accepted', rejected: 'Rejected' } as const;
type Filter = keyof typeof FILTERS;

export function Registrar({ tab, params }: { tab: string; params: URLSearchParams }) {
  const [cars, setCars] = useState<Car[] | null>(null);
  const [error, setError] = useState('');
  const load = async () => {
    setError('');
    try { setCars(await store.cars()); } catch (e) { setError(errorText(e)); }
  };
  useEffect(() => { void load(); }, []);
  useRefresh(load);

  const queue = cars?.filter(inQueue).sort((a, b) => a.updatedAt.localeCompare(b.updatedAt)) ?? [];
  const tabs = [['', queue.length ? `Review cars (${queue.length})` : 'Review cars'], ['find', 'Find a car'], ['import', 'Import from CSV']];

  return (
    <>
      <h1>For registrars</h1>
      <SignInNote />
      <nav class="tabs" aria-label="For registrars">
        {tabs.map(([t, label]) => <a key={t} href={t ? `#/registrar/${t}` : '#/registrar'} aria-current={t === tab ? 'page' : undefined}>{label}</a>)}
      </nav>
      {error && <p class="error" role="alert">{error}</p>}
      {cars && (tab === 'find' ? <FindCar cars={cars} params={params} />
        : tab === 'import' ? <ListCheck cars={cars} onImported={load} />
        : <ReviewQueue cars={cars} queue={queue} />)}
    </>
  );
}

function ReviewQueue({ cars, queue }: { cars: Car[]; queue: Car[] }) {
  return (
    <section>
      <h2>Cars to review</h2>
      {queue.length > 0 ? <><p>Open a car to check it, then accept or reject it. The longest wait is first.</p><CarList cars={queue} registrar /></>
        : <p>{cars.length ? 'No cars are waiting.' : <>The register is empty. <a href="#/registrar/import">Import cars from a CSV file</a> to start it off.</>}</p>}
    </section>
  );
}

function FindCar({ cars, params }: { cars: Car[]; params: URLSearchParams }) {
  const [query, setQuery] = useState(params.get('q') ?? '');
  const [filter, setFilter] = useState<Filter>(() => {
    const f = params.get('show') as Filter;
    return Object.hasOwn(FILTERS, f ?? '') ? f : 'all';
  });
  // Kept in the address, so Back from a car returns to the same search.
  useEffect(() => {
    const p = new URLSearchParams();
    if (query.trim()) p.set('q', query);
    if (filter !== 'all') p.set('show', filter);
    history.replaceState(null, '', `#/registrar/find${p.size ? `?${p}` : ''}`);
  }, [query, filter]);

  const found = query.trim() ? searchRegister(cars, query) : [...cars].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const matching = (f: Filter) => (f === 'all' ? found : found.filter((c) => carStatus(c) === f));
  const shown = matching(filter);

  return (
    <section>
      <h2><label for="find">Find a car</label></h2>
      <input id="find" type="search" value={query} onInput={(e) => setQuery(e.currentTarget.value)} autocomplete="off" spellcheck={false} aria-describedby="find-hint" />
      <p class="hint" id="find-hint">Search by number, owner, membership number, model, colour or notes.</p>
      <div class="filters then" role="group" aria-label="Show">
        {(Object.keys(FILTERS) as Filter[]).map((f) => <button key={f} aria-pressed={f === filter} onClick={() => setFilter(f)}>{FILTERS[f]} <b>{matching(f).length}</b></button>)}
      </div>
      <p class="sub" role="status">{shown.length === 0 ? 'No cars found.' : `${shown.length} ${shown.length === 1 ? 'car' : 'cars'}`}</p>
      <CarList key={`${filter} ${query}`} cars={shown} registrar />
    </section>
  );
}
