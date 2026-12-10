import { useEffect, useState } from 'preact/hooks';
import { identifyOther, readCommission, tidyEngine } from '../domain/commission';
import { readNearMiss } from '../domain/nearMiss';
import { readPaint, readTrim } from '../domain/paint';
import { readRegistration } from '../domain/registration';
import { preparePhoto } from '../photo';
import { carStatus, claimCar, undoCar, verdictOn } from '../store/decisions';
import { findDuplicate } from '../store/register';
import type { Car, CarDetails } from '../store/types';
import { newId } from '../id';
import { accessTo } from '../store/access';
import { BlobImage } from './BlobImage';
import { errorText, go, store } from './context';
import { DorettiNote } from './DorettiNote';
import { NearMissNote } from './NearMissNote';
import { NotAllowed } from './NotAllowed';
import { Publish } from './Publish';
import { useViewer } from './viewer';
import { Plate } from './Plate';

type Field = keyof Omit<CarDetails, 'commissionTyped'>;
type Values = Record<Field, string>;

export function CarForm({ id, commission = '', registration = '' }: { id?: string; commission?: string; registration?: string }) {
  const viewer = useViewer();
  const [publish, setPublish] = useState(false);
  const [existing, setExisting] = useState<Car | null>(null);
  const [loading, setLoading] = useState(!!id);
  const [v, setV] = useState<Values>({ commission, registration, engine: '', chassis: '', paintCode: '', trimCode: '', colour: '', notes: '' });
  const [error, setError] = useState('');
  const [duplicate, setDuplicate] = useState<Car | null>(null);
  const [saving, setSaving] = useState(false);
  const [photos, setPhotos] = useState<{ id: string; blob: Blob }[]>([]);
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    if (!id) return;
    store.car(id).then((car) => {
      setExisting(car);
      if (car) {
        const { commission, registration, engine, chassis, paintCode, trimCode, colour, notes } = car;
        setV({ commission, registration, engine, chassis, paintCode, trimCode, colour, notes });
      }
    }).catch((e) => setError(errorText(e))).finally(() => setLoading(false));
  }, [id]);

  const reading = readCommission(v.commission);
  const checked = existing && verdictOn(existing);
  const other = identifyOther(v.commission);
  const miss = readNearMiss(v.commission);
  const paint = readPaint(v.paintCode);
  const trim = readTrim(v.trimCode);
  const reg = readRegistration(v.registration);
  const set = (f: Field, value: string) => { setV((old) => ({ ...old, [f]: value })); setDuplicate(null); };

  const input = (f: Field, label: string, hint?: string, extra: object = {}) => (
    <div class="field">
      <label for={f}>{label}</label>
      <input id={f} value={v[f]} onInput={(e) => set(f, e.currentTarget.value)} autocomplete="off" spellcheck={false}
        aria-describedby={hint ? `${f}-hint` : undefined} {...extra} />
      {hint && <p class="hint" id={`${f}-hint`}>{hint}</p>}
    </div>
  );

  const addPhotos = async (files: File[]) => {
    setError('');
    setAdding(true);
    try {
      for (const f of files) {
        const photo = { id: newId(), blob: await preparePhoto(f) };
        setPhotos((p) => [...p, photo]);
      }
    } catch (err) { setError(errorText(err)); } finally { setAdding(false); }
  };

  const save = async (e: Event) => {
    e.preventDefault();
    if (saving || adding) return;
    setError('');
    if (!v.commission.trim()) { setError('Enter the commission number or VIN. It’s how the register tells cars apart.'); document.getElementById('commission')?.focus(); return; }
    setSaving(true);
    try {
      const cars = await store.cars();
      const dup = findDuplicate(cars, v.commission, id);
      if (dup) { setDuplicate(dup); return; }
      const now = new Date().toISOString();
      const trimmed = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x.trim()])) as Values;
      const changedNumber = trimmed.commission !== existing?.commission;
      const saved = cars.find((c) => c.id === id) ?? existing;
      if (saved && accessTo(saved, viewer) !== 'full') throw new Error('You can’t change this car any more.');
      // Correcting a rejected car asks a registrar to look again.
      const latest = saved && carStatus(saved) === 'rejected' ? undoCar(saved) : saved;
      let car: Car = {
        ...trimmed,
        commission: reading.best?.canonical ?? trimmed.commission.toUpperCase(),
        commissionTyped: existing && !changedNumber ? existing.commissionTyped : trimmed.commission,
        registration: trimmed.registration.toUpperCase(),
        engine: tidyEngine(trimmed.engine),
        chassis: trimmed.chassis.toUpperCase(),
        paintCode: trimmed.paintCode.toUpperCase(),
        trimCode: trimmed.trimCode.toUpperCase(),
        id: existing?.id ?? newId(),
        claim: latest?.claim ?? null,
        claimLog: latest ? latest.claimLog : [],
        publish: latest?.publish,
        road: latest?.road,
        addedBy: latest ? latest.addedBy : viewer.role === 'member' ? viewer.memberNo : '',
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      };
      if (latest?.verdict?.commission === car.commission) car.verdict = latest.verdict; // Changing the number clears it.
      if (!latest && viewer.role === 'member') car = { ...claimCar(car, { name: viewer.name, memberNo: viewer.memberNo, contact: '' }), publish };
      // Spaced a millisecond apart, so they stay in the order they were chosen.
      await store.saveAll([car], photos.map((p, i) => ({ ...p, carId: car.id, addedAt: new Date(Date.parse(now) + i).toISOString() })));
      // Ask the browser not to clear the register when the device runs low on space.
      navigator.storage?.persist?.().catch(() => {});
      go(`/car/${car.id}`);
    } catch (err) { setError(errorText(err)); } finally { setSaving(false); }
  };

  if (loading) return null;
  if (id && !existing) return <p>{error || 'That car isn’t on the register.'} <a href="#/">Back to search</a></p>;

  if (existing && accessTo(existing, viewer) !== 'full') return <NotAllowed who="the car’s owner" />;

  return (
    <form class="form" onSubmit={save} noValidate>
      <h1>{id ? 'Edit car' : 'Add a car'}</h1>
      {input('commission', 'Commission number or VIN', 'Where the plate is varies between cars.', { autocapitalize: 'characters', class: 'stamp', required: true })}
      {!id && !v.commission.trim() && <p><a href="#/number">What should my number look like?</a></p>}
      <div aria-live="polite">
        {reading.best && reading.corrected && <p class="note">Read as <b>{reading.best.canonical}</b>.</p>}
        {reading.alternatives.map((a) => (
          <p class="note" key={a.canonical}>Could it be <button type="button" class="link" onClick={() => set('commission', a.canonical)}>{a.canonical}</button>, a {a.model}? Check the last character on the plate.</p>
        ))}
        <DorettiNote typed={v.commission} onPick={(n) => set('commission', n)} />
        {miss && <NearMissNote miss={miss} onPick={(vin) => set('commission', vin)} />}
        {other && <p class="note">{other}</p>}
        {checked && checked.commission !== (reading.best?.canonical ?? v.commission.trim().toUpperCase()) && <p class="note">A registrar has checked {checked.commission}. If you save a different number, it will need checking again.</p>}
        {reading.best && <Plate decoded={reading.best} />}
        {!reading.best && !other && !miss && v.commission.trim().length > 4 && <p class="note">We can’t decode that number. You can still save it for a registrar to check.</p>}
      </div>

      {!id && (
        <div class="field">
          <p class="label" id="photos-label">Photos</p>
          <section class="photos small" aria-labelledby="photos-label">
            {photos.map((p, i) => (
              <figure key={p.id}>
                <BlobImage blob={p.blob} alt={`Photo ${i + 1}`} />
                <figcaption><button type="button" class="link" onClick={() => setPhotos((x) => x.filter((y) => y.id !== p.id))} aria-label={`Remove photo ${i + 1}`}>Remove</button></figcaption>
              </figure>
            ))}
            <label class={adding ? 'upload busy' : 'upload'}>
              <input type="file" accept="image/*" multiple disabled={adding} aria-describedby="photos-hint" onChange={(e) => {
                const el = e.currentTarget;
                void addPhotos([...(el.files ?? [])]).finally(() => { el.value = ''; });
              }} />
              {adding ? 'Adding…' : photos.length ? 'Add more photos' : 'Add photos'}
            </label>
          </section>
          <p class="hint" id="photos-hint">One of the plate is the most useful.</p>
        </div>
      )}

      <div class="pair">
        {input('registration', 'Numberplate', reg.issued ? `First registered ${reg.issued}, if it’s the original plate.` : undefined, { autocapitalize: 'characters' })}
        {input('engine', 'Engine number', undefined, { autocapitalize: 'characters' })}
      </div>
      {reg.suggestion && <p class="note">Did you mean <button type="button" class="link" onClick={() => set('registration', reg.suggestion!)}>{reg.suggestion}</button>?</p>}
      <div class="pair">
        {input('chassis', 'Chassis number', 'If stamped separately from the plate.', { autocapitalize: 'characters' })}
        {input('colour', 'Colour now')}
      </div>
      <div class="pair">
        {input('paintCode', 'Paint code', paint ? `Originally ${paint.certain ? paint.name : paint.name.toLowerCase()}. ${paint.note ?? ''}` : v.paintCode.trim() ? 'We don’t know that code. It will be saved as typed.' : 'From the plate, such as 32 or CAB.', { autocapitalize: 'characters' })}
        {input('trimCode', 'Trim code', trim ? `Originally ${trim.toLowerCase()}.` : v.trimCode.trim() ? 'We don’t know that code. It will be saved as typed.' : 'From the plate, such as 11 or PAA.', { autocapitalize: 'characters' })}
      </div>
      <div class="field">
        <label for="notes">Notes</label>
        <textarea id="notes" rows={4} value={v.notes} onInput={(e) => set('notes', e.currentTarget.value)} />
      </div>

      {!id && viewer.role === 'member' && (
        <section class="block">
          <h2>About you</h2>
          <p>You’re adding this car as <b>{viewer.name}, member {viewer.memberNo}</b>. A registrar uses that to check that it’s yours. <a href="#/welcome">That’s not me</a></p>
          <Publish checked={publish} onChange={setPublish} />
        </section>
      )}

      <div role="alert">
        {error && <p class="error">{error}</p>}
        {duplicate && <p class="error">{duplicate.commission} is already known to the register. <a href={`#/car/${duplicate.id}`}>Open its record</a></p>}
      </div>
      <div class="actions">
        <button class="button" disabled={saving || adding}>{id ? 'Save changes' : 'Add car'}</button>
        <a href={id ? `#/car/${id}` : '#/'}>Cancel</a>
      </div>
    </form>
  );
}
