import { useEffect, useRef, useState } from 'preact/hooks';
import { readCommission } from '../domain/commission';
import { preparePhoto } from '../photo';
import { claimCar, decidedAt, rejectionReason, verdictOn, withdrawClaim } from '../store/decisions';
import type { Car, Photo } from '../store/types';
import { BlobImage } from './BlobImage';
import { CarDetails } from './CarDetails';
import { newId } from '../id';
import { errorText, go, store } from './context';
import { longDate } from './dates';
import { LoadFile } from './LoadFile';
import { Plate } from './Plate';
import { SendCar } from './SendCar';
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

  const load = () => Promise.all([store.car(id), store.photos(id)]).then(([c, p]) => { setCar(c); setPhotos(p); });
  useEffect(() => { load().catch((e) => { setCar(null); setError(errorText(e)); }); }, [id]);

  if (car === undefined) return null;
  if (!car) return <p>{error || 'That car isn’t on this device.'} <a href="#/">Back to search</a></p>;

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
      {verdict && (verdict.result === 'wrong' || !d?.inRange) && (
        <div class={verdict.result === 'wrong' ? 'note differs' : 'note fits'}>
          <VerdictText verdict={verdict} />
          {verdict.result === 'wrong' && <p><a href={`#/edit/${id}`}>Correct the number</a></p>}
        </div>
      )}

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
            <p>Someone has claimed this car. A registrar needs to confirm it, so send it to one if you haven’t yet.</p>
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
        <h2>Registrars</h2>
        <p>Nothing is sent automatically. You can send this car to a registrar to check. You’ll only see what they decide if they send you a file back and you load it here.</p>
        <SendCar car={car} photos={photos} to="registrar" />
        <div class="actions then">
          <LoadFile label="Load a registrar’s reply" onLoaded={load} />
          <a href={`#/review/${id}`}>I’m a registrar: review this car</a>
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

function ClaimForm({ onSubmit, onCancel }: { onSubmit: (c: { name: string; memberNo: string; contact: string }) => void; onCancel: () => void }) {
  const [error, setError] = useState('');
  return (
    <form class="form" noValidate onSubmit={(e) => {
      e.preventDefault();
      const f = new FormData(e.currentTarget as HTMLFormElement);
      const get = (k: string) => String(f.get(k) ?? '').trim();
      if (!get('name') || !get('contact')) { setError('Enter your name and a way for a registrar to reach you.'); return; }
      onSubmit({ name: get('name'), memberNo: get('memberNo'), contact: get('contact') });
    }}>
      <p>A registrar uses these details to check your claim. They don’t appear on this page, but there’s no sign-in, so anyone using this device can find them on the registrars’ pages. Anyone you send this car to, or who gets a register file saved from this device, can see them too.</p>
      <div class="pair">
        <div class="field"><label for="name">Your name</label><input id="name" name="name" autocomplete="name" /></div>
        <div class="field"><label for="memberNo">Membership number (optional)</label><input id="memberNo" name="memberNo" autocomplete="off" /></div>
      </div>
      <div class="field"><label for="contact">Email or phone</label><input id="contact" name="contact" autocomplete="email" /></div>
      {error && <p class="error" role="alert">{error}</p>}
      <div class="actions"><button class="button">Claim this car</button><button type="button" class="link" onClick={onCancel}>Cancel</button></div>
    </form>
  );
}
