import { readPaint, readTrim } from '../domain/paint';
import { ROAD } from './RoadStatus';
import type { Car } from '../store/types';

export function CarDetails({ car }: { car: Car }) {
  const paint = readPaint(car.paintCode);
  const trim = readTrim(car.trimCode);
  const details: [string, preact.ComponentChildren][] = [
    ['Numberplate', car.registration],
    ['Engine number', car.engine],
    ['Chassis number', car.chassis],
    ['Colour now', car.colour],
    ['Original colour', car.paintCode && <>{paint && <i class="swatch" style={{ background: paint.swatch }} />}{paint ? `${paint.name} (${car.paintCode})` : `Code ${car.paintCode}`}</>],
    ['Original trim', car.trimCode && (trim ? `${trim} (${car.trimCode})` : `Code ${car.trimCode}`)],
    ['SORN status', car.road && ROAD[car.road.status]],
    ['Notes', car.notes],
  ];
  const known = details.filter(([, x]) => x);
  return known.length > 0 ? <dl class="details">{known.map(([k, x]) => <div key={k}><dt>{k}</dt><dd>{x}</dd></div>)}</dl> : null;
}
