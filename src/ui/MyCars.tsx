import { useEffect, useState } from 'preact/hooks';
import { isClaimant } from '../store/access';
import type { Car } from '../store/types';
import { CarList } from './CarList';
import { errorText, store } from './context';
import { useRefresh } from './useRefresh';
import { useViewer } from './viewer';

export function MyCars() {
  const viewer = useViewer();
  const [cars, setCars] = useState<Car[] | null>(null);
  const [error, setError] = useState('');
  const load = () => { store.cars().then(setCars, (e) => setError(errorText(e))); };
  useEffect(load, []);
  useRefresh(load);
  const mine = cars?.filter((c) => isClaimant(c, viewer));
  return (
    <>
      <h1>My cars</h1>
      {error && <p class="error" role="alert">{error}</p>}
      {mine && (mine.length > 0 ? <CarList cars={mine} /> : <p>You haven’t registered a car yet. <a href="#/why">Why register my car?</a></p>)}
      {mine && <p class="then"><a class="button" href="#/add">{mine.length ? 'Add another car' : 'Add my car'}</a></p>}
    </>
  );
}
