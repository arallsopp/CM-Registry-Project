import { useEffect, useState } from 'preact/hooks';
import { readCommission } from '../domain/commission';
import type { Car } from '../store/types';
import { store } from './context';
import { BlobImage } from './BlobImage';

function Row({ car }: { car: Car }) {
  const [photo, setPhoto] = useState<Blob | null>(null);
  useEffect(() => { store.photos(car.id).then((p) => setPhoto(p[0]?.blob ?? null), () => {}); }, [car.id]);
  const d = readCommission(car.commission).best;
  const year = d?.facts.find((f) => f.label === 'Model year')?.value;
  return (
    <li>
      <a class="row" href={`#/car/${car.id}`}>
        <span class="thumb">{photo && <BlobImage blob={photo} alt="" />}</span>
        <span>
          <b>{[year, d?.model ?? 'Model unknown'].filter(Boolean).join(' ')}</b>
          <span class="sub">{[car.commission, car.registration, car.colour].filter(Boolean).join(', ')}</span>
        </span>
        {car.claim && car.claim.status !== 'rejected' && <span class="tag">{car.claim.status === 'confirmed' ? 'Owner confirmed' : 'Claim pending'}</span>}
      </a>
    </li>
  );
}

export const CarList = ({ cars }: { cars: Car[] }) => <ul class="cars">{cars.map((c) => <Row key={c.id} car={c} />)}</ul>;
