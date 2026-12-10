import type { Car, Road } from '../store/types';
import { longDate } from './dates';

export const ROAD: Record<Road['status'], string> = { taxed: 'Taxed, for use on the road', sorn: 'SORN, off the road' };

export function RoadStatus({ car, onChange }: { car: Car; onChange: (road: Road | undefined) => void }) {
  return (
    <section class="block">
      <h2><label for="road">SORN status</label></h2>
      <select id="road" value={car.road?.status ?? ''} aria-describedby="road-hint" onChange={(e) => {
        const status = e.currentTarget.value as Road['status'] | '';
        onChange(status ? { status, at: new Date().toISOString() } : undefined);
      }}>
        <option value="">Not given</option>
        {(Object.keys(ROAD) as Road['status'][]).map((s) => <option key={s} value={s}>{ROAD[s]}</option>)}
      </select>
      <p class="hint" id="road-hint">
        {car.road && longDate(car.road.at) && `Updated ${longDate(car.road.at)}. `}This only changes the register, and doesn’t tell DVLA. <a href="https://www.gov.uk/check-vehicle-tax" target="_blank" rel="noopener">Check what DVLA has</a>
      </p>
    </section>
  );
}
