import { useEffect, useRef, useState } from 'preact/hooks';
import { readCommission } from '../domain/commission';
import { preparePhoto } from '../photo';
import { claimCar, decidedAt, rejectionReason, verdictOn, withdrawClaim } from '../store/decisions';
import { carEmail } from '../store/email';
import type { Car, Photo } from '../store/types';
import { AboutYou, readAboutYou, type Owner } from './AboutYou';
import { BlobImage } from './BlobImage';
import { CarDetails } from './CarDetails';
import { newId } from '../id';
import { errorText, go, samePhotos, store } from './context';
import { longDate } from './dates';
import { Plate } from './Plate';
import { useRefresh } from './useRefresh';
import { VerdictText } from './VerdictText';

export function CarPage({ id }: { id: string }) {
  const [car, setCar] = useState<Car | null | undefined>(undefined);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [claiming, setClaiming] = useState(false);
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
  // Claims carry their own dates. Changing updatedAt too would let this copy's details replace newer ones elsewhere.
  const update = (change: (c: Car) => Car) => attempt(async () => {
    const next = change((await store.car(id)) ?? car);
    await store.saveCar(next);
    setCar(next);
  });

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

      <CarDetails car={car} />

      <section class="block" id="ownership">
        <h2>Ownership</h2>
        {claiming ? (
          <ClaimForm onCancel={() => setClaiming(false)} onSubmit={(who) => {
            setClaiming(false);
            void update((c) => claimCar(c, who));
          }} />
        ) : car.claim?.status === 'confirmed' ? (
          <p>A registrar has confirmed the owner of this car.</p>
        ) : car.claim?.status === 'pending' ? (
          <>
            <p>Someone has claimed this car. A registrar needs to confirm it.</p>
            <button class="button quiet" onClick={() => update(withdrawClaim)}>Withdraw claim</button>
          </>
        ) : (
          <>
            {car.claim ? (
              <div class="note differs">
                <p><b>A registrar rejected the claim on this car{longDate(decidedAt(car)) && ` on ${longDate(decidedAt(car))}`}.</b></p>
                {rejectionReason(car) && <p class="said">{rejectionReason(car)}</p>}
              </div>
            ) : <p>Nobody has claimed this car.</p>}
            <button class="button" onClick={() => setClaiming(true)}>{car.claim ? 'Claim it again' : 'This is my car'}</button>
          </>
        )}
      </section>

      <section class="block">
        <div class="actions">
          <a href={carEmail(car)}>Send this as an email</a>
          <a href={`#/review/${id}`}>Review this car as a registrar</a>
        </div>
      </section>

      <section class="block remove">
        {confirmingDelete ? (
          <div class="actions">
            <span>Remove this car and its photos? This can’t be undone.</span>
            <button class="button danger" onClick={() => attempt(async () => { await store.deleteCar(id); go('/'); })}>Remove car</button>
            <button class="link" onClick={() => setConfirmingDelete(false)}>Keep it</button>
          </div>
        ) : <button class="link" onClick={() => setConfirmingDelete(true)}>Remove this car</button>}
      </section>
    </article>
  );
}

function ClaimForm({ onSubmit, onCancel }: { onSubmit: (owner: Owner) => void; onCancel: () => void }) {
  const [error, setError] = useState('');
  return (
    <form class="form" noValidate onSubmit={(e) => {
      e.preventDefault();
      const r = readAboutYou(e.currentTarget as HTMLFormElement);
      if (r.problem !== undefined) setError(r.problem); else onSubmit(r.owner);
    }}>
      <h3>About you</h3>
      <p>A registrar uses these details to check that the car is yours. They don’t appear on this page.</p>
      <AboutYou />
      {error && <p class="error" role="alert">{error}</p>}
      <div class="actions"><button class="button">Claim this car</button><button type="button" class="link" onClick={onCancel}>Cancel</button></div>
    </form>
  );
}
