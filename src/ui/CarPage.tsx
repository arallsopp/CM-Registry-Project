import { useEffect, useRef, useState } from 'preact/hooks';
import { readCommission } from '../domain/commission';
import { preparePhoto } from '../photo';
import { accessTo, isClaimant } from '../store/access';
import { carStatus, claimCar, verdictOn, withdrawClaim } from '../store/decisions';
import { carEmail } from '../store/email';
import type { Car, Photo } from '../store/types';
import { BlobImage } from './BlobImage';
import { CarDetails } from './CarDetails';
import { newId } from '../id';
import { errorText, go, samePhotos, store } from './context';
import { OtherCar } from './OtherCar';
import { Publish } from './Publish';
import { RoadStatus } from './RoadStatus';
import { useViewer } from './viewer';
import { Plate } from './Plate';
import { useRefresh } from './useRefresh';
import { VerdictText } from './VerdictText';

export function CarPage({ id }: { id: string }) {
  const viewer = useViewer();
  const [car, setCar] = useState<Car | null | undefined>(undefined);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [removing, setRemoving] = useState('');
  const file = useRef<HTMLInputElement>(null);

  const load = () => Promise.all([store.car(id), store.photos(id)]).then(([c, p]) => { setCar(c); setPhotos(samePhotos(p)); });
  useEffect(() => { load().catch((e) => { setCar(null); setError(errorText(e)); }); }, [id]);
  useRefresh(() => { if (!busy) load().catch((e) => setError(errorText(e))); });

  if (car === undefined) return null;
  if (!car) return <p>{error || 'That car isn’t on the register.'} <a href="#/">Back to search</a></p>;

  const d = readCommission(car.commission).best;
  const verdict = verdictOn(car);
  const year = d?.facts.find((f) => f.label === 'Model year')?.value;
  const title = [year, d?.model ?? 'Triumph TR'].filter(Boolean).join(' ');

  const attempt = async (work: () => Promise<void>) => {
    setError('');
    try { await work(); } catch (e) { setError(errorText(e)); }
  };
  const update = (change: (c: Car) => Car) => attempt(async () => {
    const next = change((await store.car(id)) ?? car);
    await store.saveCar(next);
    setCar(next);
  });

  const access = accessTo(car, viewer);
  const mine = isClaimant(car, viewer);
  if (access !== 'full') {
    return <OtherCar car={car} photos={photos} title={title} access={access} role={viewer.role} mine={mine} error={error}
      onWithdraw={() => update(withdrawClaim)}
      onClaim={() => update((c) => {
        if (viewer.role !== 'member') return c;
        if (c.claim && c.claim.status !== 'rejected') throw new Error('Someone else has just claimed this car.');
        return claimCar(c, { name: viewer.name, memberNo: viewer.memberNo, contact: '' });
      })} />;
  }

  const addPhotos = async (files: File[]) => {
    setBusy(true);
    await attempt(async () => {
      for (const f of files) {
        const photo: Photo = { id: newId(), carId: id, blob: await preparePhoto(f), addedAt: new Date().toISOString() };
        await store.savePhoto(photo);
        setPhotos((p) => [...p, photo]);
      }
    });
    setBusy(false);
    if (file.current) file.current.value = '';
  };

  return (
    <article>
      <div class="title">
        <h1>{title}</h1>
        <a href={`#/edit/${id}`}>Edit details</a>
      </div>
      {error && <p class="error" role="alert">{error}</p>}

      <section class="photos" aria-label="Photographs">
        {photos.map((p, i) => (
          <figure key={p.id}>
            <BlobImage blob={p.blob} alt={`${title}, photo ${i + 1}`} />
            {removing === p.id
              ? <figcaption>Remove this photo?
                  <button class="link" onClick={() => attempt(async () => { await store.deletePhoto(p.id); setPhotos((x) => x.filter((y) => y.id !== p.id)); })}>Remove</button>
                  <button class="link" onClick={() => setRemoving('')}>Keep</button></figcaption>
              : <figcaption><button class="link" onClick={() => setRemoving(p.id)} aria-label={`Remove photo ${i + 1}`}>Remove</button></figcaption>}
          </figure>
        ))}
        <label class={busy ? 'upload busy' : 'upload'}>
          <input ref={file} type="file" accept="image/*" multiple disabled={busy} onChange={(e) => addPhotos([...(e.currentTarget.files ?? [])])} />
          {busy ? 'Adding…' : photos.length ? 'Add more photos' : 'Add a photo'}
        </label>
      </section>

      {d ? <Plate decoded={d} verdict={verdict} /> : <p class="note">We can’t decode <b>{car.commission}</b>.{!verdict && ' A registrar can check it.'}</p>}
      {verdict ? (
        <div class={verdict.result === 'wrong' ? 'note differs' : 'note fits'}>
          <VerdictText verdict={verdict} />
          {verdict.result === 'wrong' && <p><a href={`#/edit/${id}`}>Correct this car</a>, and it will wait for a registrar again.</p>}
        </div>
      ) : <p class="note">Waiting for a registrar to accept this car.</p>}

      <CarDetails car={{ ...car, road: undefined }} />

      <RoadStatus car={car} onChange={(road) => update((c) => ({ ...c, road }))} />

      <section class="block" id="ownership">
        <h2>Ownership</h2>
        {mine ? (
          <>
            {car.claim!.status === 'confirmed' ? <p>A registrar has confirmed that this car is yours.</p>
              : <p>A registrar needs to confirm that this car is yours. <button class="link" onClick={() => update(withdrawClaim)}>It isn’t mine</button></p>}
            <Publish checked={!!car.publish} onChange={(publish) => update((c) => ({ ...c, publish }))} />
          </>
        ) : <p>{car.claim && car.claim.status !== 'rejected' ? `${car.claim.status === 'confirmed' ? 'A registrar has confirmed the owner' : 'A member has claimed this car'}. ${car.publish ? 'They’ve agreed' : 'They haven’t agreed'} to show it to other members.` : 'Nobody owns this car on the register.'}</p>}
      </section>

      <section class="block">
        <div class="actions">
          <a href={carEmail(car)}>Send this as an email</a>
          {viewer.role === 'registrar' && <a href={`#/review/${id}`}>Review this car</a>}
        </div>
      </section>

      {(viewer.role === 'registrar' || carStatus(car) !== 'accepted') && <section class="block remove">
        {confirmingDelete ? (
          <div class="actions">
            <span>Remove this car and its photos? This can’t be undone.</span>
            <button class="button danger" onClick={() => attempt(async () => { await store.deleteCar(id); go('/'); })}>Remove car</button>
            <button class="link" onClick={() => setConfirmingDelete(false)}>Keep it</button>
          </div>
        ) : <button class="link" onClick={() => setConfirmingDelete(true)}>Remove this car</button>}
      </section>}
    </article>
  );
}
