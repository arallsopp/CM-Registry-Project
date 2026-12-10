import { useEffect, useState } from 'preact/hooks';
import { readCommission } from '../domain/commission';
import { accessTo } from '../store/access';
import { carStatus } from '../store/decisions';
import type { Car, Photo } from '../store/types';
import { samePhotos, store } from './context';
import { BlobImage } from './BlobImage';
import { useViewer } from './viewer';

const PAGE = 50;
const STATUS = { waiting: 'Waiting for a registrar', accepted: 'Accepted', rejected: 'Rejected' };

const statusText = (car: Car) => {
  const status = carStatus(car);
  return status === 'accepted' && car.claim?.status === 'pending' ? 'Accepted, owner to check' : STATUS[status];
};

function Row({ car, registrar }: { car: Car; registrar?: boolean }) {
  const access = accessTo(car, useViewer());
  const known = access === 'known';
  const [photos, setPhotos] = useState<Photo[]>([]);
  // A new copy of the car means the list was refreshed, so its photos may have changed too.
  useEffect(() => { if (!known) store.photos(car.id).then((p) => setPhotos(samePhotos(p)), () => {}); }, [car, known]);
  const d = readCommission(car.commission).best;
  const year = d?.facts.find((f) => f.label === 'Model year')?.value;
  const owner = car.claim && car.claim.status !== 'rejected' ? [car.claim.name, car.claim.memberNo && `member ${car.claim.memberNo}`].filter(Boolean).join(', ') : 'No owner';
  return (
    <li>
      <a class="row" href={registrar ? `#/review/${car.id}` : `#/car/${car.id}`}>
        <span class="thumb">{!known && photos[0] && <BlobImage blob={photos[0].blob} alt="" />}</span>
        <span>
          <b>{[year, d?.model ?? 'Model unknown'].filter(Boolean).join(' ')}</b>
          <span class="sub">{known ? 'A known car' : [car.commission, car.registration, car.colour].filter(Boolean).join(', ')}</span>
          {registrar && <span class="sub">{owner}</span>}
        </span>
        <span class="tag">{access === 'full' ? statusText(car) : carStatus(car) === 'accepted' ? 'On the register' : 'Being checked'}</span>
      </a>
    </li>
  );
}

/** For registrars, each car shows its owner and opens for review. */
export function CarList({ cars, registrar }: { cars: Car[]; registrar?: boolean }) {
  const [limit, setLimit] = useState(PAGE);
  return (
    <>
      <ul class="cars">{cars.slice(0, limit).map((c) => <Row key={c.id} car={c} registrar={registrar} />)}</ul>
      {cars.length > limit && <button class="button quiet then" onClick={() => setLimit(limit + PAGE)}>Show more ({cars.length - limit} left)</button>}
    </>
  );
}
