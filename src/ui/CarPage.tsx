import { useEffect, useRef, useState } from 'preact/hooks';
import { readCommission } from '../domain/commission';
import { readPaint, readTrim } from '../domain/paint';
import { preparePhoto } from '../photo';
import type { Car, Photo } from '../store/types';
import { BlobImage } from './BlobImage';
import { newId } from '../id';
import { errorText, go, store } from './context';
import { Plate } from './Plate';

export function CarPage({ id }: { id: string }) {
  const [car, setCar] = useState<Car | null | undefined>(undefined);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [removing, setRemoving] = useState('');
  const file = useRef<HTMLInputElement>(null);

  useEffect(() => {
    Promise.all([store.car(id), store.photos(id)]).then(([c, p]) => { setCar(c); setPhotos(p); },
      (e) => { setCar(null); setError(errorText(e)); });
  }, [id]);

  if (car === undefined) return null;
  if (!car) return <p>{error || 'That car isn’t on this device.'} <a href="#/">Back to search</a></p>;

  const d = readCommission(car.commission).best;
  const paint = readPaint(car.paintCode);
  const trim = readTrim(car.trimCode);
  const year = d?.facts.find((f) => f.label === 'Model year')?.value;
  const title = [year, d?.model ?? 'Triumph TR'].filter(Boolean).join(' ');

  const attempt = async (work: () => Promise<void>) => {
    setError('');
    try { await work(); } catch (e) { setError(errorText(e)); }
  };
  const update = (change: Partial<Car>) => attempt(async () => {
    const next = { ...car, ...change, updatedAt: new Date().toISOString() };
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

  const details: [string, preact.ComponentChildren][] = [
    ['Numberplate', car.registration],
    ['Engine number', car.engine],
    ['Chassis number', car.chassis],
    ['Colour now', car.colour],
    ['Original colour', car.paintCode && <>{paint && <i class="swatch" style={{ background: paint.swatch }} />}{paint ? `${paint.name} (${car.paintCode})` : `Code ${car.paintCode}`}</>],
    ['Original trim', car.trimCode && (trim ? `${trim} (${car.trimCode})` : `Code ${car.trimCode}`)],
    ['Notes', car.notes],
  ];
  const known = details.filter(([, x]) => x);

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

      {d ? <Plate decoded={d} /> : <p class="note">We can’t decode <b>{car.commission}</b>. A registrar can check it.</p>}

      {known.length > 0 && <dl class="details">{known.map(([k, x]) => <div key={k}><dt>{k}</dt><dd>{x}</dd></div>)}</dl>}

      <section class="block" id="ownership">
        <h2>Ownership</h2>
        {car.claim ? (
          <>
            <p>{car.claim.status === 'confirmed' ? 'A registrar has confirmed the owner of this car.' : 'Someone has claimed this car. A registrar needs to confirm it.'}</p>
            {car.claim.status === 'pending' && <button class="button quiet" onClick={() => update({ claim: null })}>Withdraw claim</button>}
          </>
        ) : claiming ? (
          <ClaimForm onCancel={() => setClaiming(false)} onSubmit={(c) => {
            setClaiming(false);
            void update({ claim: { ...c, status: 'pending', at: new Date().toISOString() } });
          }} />
        ) : (
          <><p>Nobody has claimed this car.</p><button class="button" onClick={() => setClaiming(true)}>This is my car</button></>
        )}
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
      <p>Only registrars see these details. They don’t appear on the car’s record, but they are included in register files saved from this device.</p>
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
