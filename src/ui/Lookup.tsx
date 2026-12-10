import { useEffect, useMemo, useState } from 'preact/hooks';
import { identifyOther, readCommission } from '../domain/commission';
import { readNearMiss } from '../domain/nearMiss';
import { readRegistration } from '../domain/registration';
import { findCars, visibleCars } from '../store/access';
import { carStatus } from '../store/decisions';
import type { Car } from '../store/types';
import { errorText, store } from './context';
import { CarList } from './CarList';
import { DorettiNote } from './DorettiNote';
import { NearMissNote } from './NearMissNote';
import { useRefresh } from './useRefresh';
import { useViewer } from './viewer';
import { JoinNote } from './WhyRegister';
import { Plate } from './Plate';

export function Lookup({ initial }: { initial: string }) {
  const viewer = useViewer();
  const visitor = viewer.role === 'visitor';
  const [query, setQuery] = useState(initial);
  const [cars, setCars] = useState<Car[] | null>(null);
  const [error, setError] = useState('');

  const load = () => { store.cars().then(setCars, (e) => setError(errorText(e))); };
  useEffect(load, []);
  useRefresh(load);

  const update = (q: string) => {
    setQuery(q);
    // Keep the search in the address, so Back from a car returns to it.
    history.replaceState(null, '', q.trim() ? `#/?q=${encodeURIComponent(q)}` : '#/');
  };

  const { reading, other, reg, miss } = useMemo(() => ({
    reading: readCommission(query), other: identifyOther(query), reg: readRegistration(query), miss: readNearMiss(query),
  }), [query]);
  const matches = useMemo(() => (cars ? findCars(cars, query, viewer) : []), [cars, query, viewer]);

  // "TRB 123C" can look like a faulty commission number. If it's a good numberplate, trust that.
  const best = reading.best && !reading.best.inRange && reg.isUk ? null : reading.best;
  const asked = query.trim().length > 2;
  const isReg = !best && !other && reg.isUk;
  const total = cars?.filter((c) => viewer.role === 'registrar' || carStatus(c) === 'accepted').length ?? 0;
  const listed = visibleCars(cars ?? [], viewer).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const enc = encodeURIComponent;

  return (
    <>
      <div class="finder">
        <h1><label for="q">Find a car by any of its numbers</label></h1>
        <input id="q" class="stamp" value={query} onInput={(e) => update(e.currentTarget.value)} placeholder="CP2727 O"
          autocomplete="off" autocapitalize="characters" spellcheck={false} enterkeyhint="search" aria-describedby="q-help" />
        <p id="q-help" class="hint">Commission number, VIN, numberplate, engine or chassis number. Mixing up O and 0, or L and 1, is fine.</p>
        <p class="help"><a href="#/number">What should my number look like?</a></p>
      </div>
      {error && <p class="error" role="alert">{error}</p>}

      <div aria-live="polite">
        {asked && best && (
          <>
            {reading.corrected && <p class="note">Read as <b>{best.canonical}</b>.</p>}
            <Plate decoded={best} />
            {reading.alternatives.map((a) => (
              <p class="note" key={a.canonical}>
                Could it be <button class="link" onClick={() => update(a.canonical)}>{a.canonical}</button>, a {a.model}? Check the last character on the plate.
              </p>
            ))}
          </>
        )}
        <DorettiNote typed={query} onPick={update} />
        {miss && <NearMissNote miss={miss} onPick={update} />}
        {asked && other && <p class="note">{other}</p>}
        {asked && !best && reg.suggestion && (
          <p class="note">If that’s a numberplate, did you mean <button class="link" onClick={() => update(reg.suggestion!)}>{reg.suggestion}</button>?</p>
        )}
        {asked && cars && (
          <section class="block">
            <h2>On the register</h2>
            {matches.length > 0 ? <CarList cars={matches} /> : <p>No car with that number yet.</p>}
            {!visitor && matches.length === 0 && (best || isReg || other === null) && (
              <a class="button" href={best ? `#/add?n=${enc(best.canonical)}` : isReg ? `#/add?r=${enc(query.trim().toUpperCase())}` : miss ? `#/add?n=${enc(query.trim().toUpperCase())}` : '#/add'}>
                {best ? `Add ${best.canonical}` : 'Add this car'}
              </a>
            )}
          </section>
        )}
        {!asked && cars && (
          <section class="block">
            <h2>{total ? `${total} ${total === 1 ? 'car' : 'cars'} on the register` : 'No cars on the register yet'}</h2>
            {visitor ? <p>Type a number above to decode it, and see whether the car is known.</p>
              : <>
                {viewer.role === 'member' && <p>These are your cars, and those other members have chosen to show. Search for a number to see whether any other car is known.</p>}
                {listed.length > 0 && <CarList cars={listed} />}
              </>}
          </section>
        )}
        {visitor && <JoinNote />}
      </div>
    </>
  );
}
