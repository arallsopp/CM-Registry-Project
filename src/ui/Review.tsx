import { useEffect, useState } from 'preact/hooks';
import { readCommission } from '../domain/commission';
import { warnings } from '../domain/warnings';
import { confirmClaim, decidedAt, giveVerdict, rejectClaim, rejectionReason, releaseCar, undoDecision, undoVerdict, verdictOn } from '../store/decisions';
import { findDuplicate } from '../store/register';
import type { Car, Photo } from '../store/types';
import { BlobImage } from './BlobImage';
import { CarDetails } from './CarDetails';
import { errorText, store } from './context';
import { longDate } from './dates';
import { Plate } from './Plate';
import { SendCar } from './SendCar';
import { VerdictText } from './VerdictText';

/** Everything a registrar needs to decide about one car. */
export function Review({ id }: { id: string }) {
  const [car, setCar] = useState<Car | null | undefined>(undefined);
  const [twin, setTwin] = useState<Car | null>(null);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([store.cars(), store.photos(id)]).then(([cars, p]) => {
      const found = cars.find((c) => c.id === id) ?? null;
      setCar(found);
      setTwin(found && findDuplicate(cars, found.commission, id));
      setPhotos(p);
    }, (e) => { setCar(null); setError(errorText(e)); });
  }, [id]);

  if (car === undefined) return null;
  if (!car) return <p>{error || 'That car isn’t on this device.'} <a href="#/registrar">Back to registrars</a></p>;

  /** Decide on the car as it's saved now, in case it has changed since this screen opened. */
  const decide = async (change: (c: Car) => Car) => {
    setError('');
    try {
      const saved = await store.car(id);
      if (!saved) throw new Error('That car isn’t on this device any more.');
      const stale = saved.claim?.at !== car.claim?.at || saved.claim?.status !== car.claim?.status || saved.commission !== car.commission;
      if (stale) { setCar(saved); throw new Error('This car has changed since you opened it. Check it again, then decide.'); }
      const next = change(saved);
      await store.saveCar(next);
      setCar(next);
    } catch (e) { setError(errorText(e)); }
  };

  const decoded = readCommission(car.commission).best;
  const verdict = verdictOn(car);
  const worries = warnings(car);
  if (twin) worries.unshift(`Another car on this device has the same number: ${twin.commission}.`);
  if (photos.length === 0) worries.push('There are no photos to check the number against.');

  return (
    <article>
      <div class="title">
        <h1>Review {car.commission}</h1>
        <a href="#/registrar">Back to registrars</a>
      </div>
      <p class="note">There’s no sign-in yet, so anyone using this device can see this page, including the claimant’s details.</p>
      {error && <p class="error" role="alert">{error}</p>}

      {photos.length > 0 && (
        <section class="photos whole" aria-label="Photographs">
          {photos.map((p, i) => <figure key={p.id}><BlobImage blob={p.blob} alt={`${car.commission}, photo ${i + 1}`} /></figure>)}
        </section>
      )}

      {worries.length > 0 && (
        <div class="note differs">
          <p><b>{worries.length === 1 ? 'Warning' : `${worries.length} warnings`}</b></p>
          <ul>{worries.map((w) => <li key={w}>{w}</li>)}</ul>
        </div>
      )}

      {decoded ? <Plate decoded={decoded} verdict={verdict} /> : <p class="note">We can’t decode <b>{car.commission}</b>.</p>}
      <dl class="details"><div><dt>Originally typed as</dt><dd class="typed">{car.commissionTyped}</dd></div></dl>
      <CarDetails car={car} />
      <p class="then"><a href={`#/car/${id}`}>Open the car’s page</a></p>

      <section class="block">
        <h2>Is the number right?</h2>
        {verdict ? (
          <><VerdictText verdict={verdict} /><button class="button quiet" onClick={() => decide(undoVerdict)}>Undo this verdict</button></>
        ) : <VerdictForm onGive={(result, note) => decide((c) => giveVerdict(c, result, note))} />}
      </section>

      <section class="block">
        <h2>Is this the owner?</h2>
        {car.claim ? <ClaimReview key={`${car.claim.at} ${car.claim.status}`} car={car} decide={decide} /> : <p>Nobody has claimed this car.</p>}
      </section>

      <section class="block">
        <h2>Tell the member</h2>
        <p>What you decide is saved on this device only. The member won’t see it unless you send them a file, and they load it.</p>
        <SendCar car={car} photos={photos} to="member" />
      </section>
    </article>
  );
}

function VerdictForm({ onGive }: { onGive: (result: 'genuine' | 'wrong', note: string) => void }) {
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  return (
    <form class="form" noValidate onSubmit={(e) => e.preventDefault()}>
      <div class="field">
        <label for="verdict-note">Note</label>
        <textarea id="verdict-note" rows={2} value={note} aria-describedby="verdict-hint" onInput={(e) => setNote(e.currentTarget.value)} />
        <p class="hint" id="verdict-hint">Optional if it’s genuine. If not, say what to correct. It appears on the car’s page.</p>
      </div>
      {error && <p class="error" role="alert">{error}</p>}
      <div class="actions">
        <button type="button" class="button" onClick={() => onGive('genuine', note.trim())}>Checked, it’s genuine</button>
        <button type="button" class="button quiet" onClick={() => {
          if (note.trim()) { onGive('wrong', note.trim()); return; }
          setError('Add a note saying what needs correcting.');
          document.getElementById('verdict-note')?.focus();
        }}>Needs correcting</button>
      </div>
    </form>
  );
}

function ClaimReview({ car, decide }: { car: Car; decide: (change: (c: Car) => Car) => void }) {
  const [asking, setAsking] = useState<'' | 'reject' | 'release'>('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const claim = car.claim!;
  const on = longDate(decidedAt(car));
  const when = on && ` on ${on}`;

  return (
    <>
      <dl class="details">
        <div><dt>Claimed by</dt><dd>{claim.name}</dd></div>
        <div><dt>Membership number</dt><dd>{claim.memberNo || 'Not given'}</dd></div>
        <div><dt>Email or phone</dt><dd>{claim.contact}</dd></div>
        {longDate(claim.at) && <div><dt>Claimed on</dt><dd>{longDate(claim.at)}</dd></div>}
      </dl>

      <div class="then">
        {claim.status === 'pending' && asking === '' && (
          <div class="actions">
            <button class="button" onClick={() => decide(confirmClaim)}>Confirm this owner</button>
            <button class="button quiet" onClick={() => setAsking('reject')}>Reject the claim</button>
          </div>
        )}
        {claim.status === 'pending' && asking === 'reject' && (
          <form class="form" noValidate onSubmit={(e) => {
            e.preventDefault();
            if (!reason.trim()) { setError('Say why you’re rejecting the claim.'); document.getElementById('reason')?.focus(); return; }
            decide((c) => rejectClaim(c, reason.trim()));
          }}>
            <div class="field">
              <label for="reason">Why are you rejecting it?</label>
              <textarea id="reason" rows={3} value={reason} aria-describedby="reason-hint" onInput={(e) => setReason(e.currentTarget.value)} />
              <p class="hint" id="reason-hint">This appears on the car’s page, so leave out anyone’s contact details.</p>
            </div>
            {error && <p class="error" role="alert">{error}</p>}
            <div class="actions"><button class="button danger">Reject the claim</button><button type="button" class="link" onClick={() => { setAsking(''); setError(''); }}>Cancel</button></div>
          </form>
        )}

        {claim.status === 'confirmed' && (
          <>
            <p><b>Confirmed as the owner{when}.</b></p>
            {asking === 'release' ? (
              <>
                <p>Release this car so a new owner can claim it? The details above will be removed, and you can’t undo that.</p>
                <div class="actions">
                  <button class="button danger" onClick={() => decide(releaseCar)}>Release the car</button>
                  <button class="link" onClick={() => setAsking('')}>Keep this owner</button>
                </div>
              </>
            ) : (
              <div class="actions">
                <button class="button quiet" onClick={() => decide(undoDecision)}>Undo confirmation</button>
                <button class="button quiet" onClick={() => setAsking('release')}>Release for a new owner</button>
              </div>
            )}
          </>
        )}

        {claim.status === 'rejected' && (
          <>
            <p><b>Claim rejected{when}.</b></p>
            {rejectionReason(car) && <p class="said">{rejectionReason(car)}</p>}
            <button class="button quiet" onClick={() => decide(undoDecision)}>Undo rejection</button>
          </>
        )}
      </div>
    </>
  );
}
