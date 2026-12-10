import { useEffect, useState } from 'preact/hooks';
import { readCommission } from '../domain/commission';
import { warnings } from '../domain/warnings';
import { acceptCar, confirmClaim, decidedAt, inQueue, rejectCar, rejectClaim, rejectionReason, releaseCar, undoCar, undoDecision, verdictOn } from '../store/decisions';
import { carEmail } from '../store/email';
import { findDuplicate } from '../store/register';
import type { Car, Photo } from '../store/types';
import { BlobImage } from './BlobImage';
import { CarDetails } from './CarDetails';
import { errorText, samePhotos, store } from './context';
import { longDate } from './dates';
import { Plate } from './Plate';
import { SignInNote } from './SignInNote';
import { useRefresh } from './useRefresh';
import { VerdictText } from './VerdictText';

/** Everything a registrar needs to decide about one car. */
export function Review({ id }: { id: string }) {
  const [car, setCar] = useState<Car | null | undefined>(undefined);
  const [twin, setTwin] = useState<Car | null>(null);
  const [others, setOthers] = useState<Car[]>([]);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [error, setError] = useState('');

  const load = () => {
    Promise.all([store.cars(), store.photos(id)]).then(([cars, p]) => {
      const found = cars.find((c) => c.id === id) ?? null;
      setCar(found);
      setTwin(found && findDuplicate(cars, found.commission, id));
      setOthers(cars.filter((c) => c.id !== id && inQueue(c)).sort((a, b) => a.updatedAt.localeCompare(b.updatedAt)));
      setPhotos(samePhotos(p));
    }, (e) => { setCar(null); setError(errorText(e)); });
  };
  useEffect(load, [id]);
  useRefresh(load);

  if (car === undefined) return null;
  if (!car) return <p>{error || 'That car isn’t on the register.'} <a href="#/registrar">Back to registrars</a></p>;

  /** Decide on the car as it's saved now, in case it has changed since this screen opened. */
  const decide = async (change: (c: Car) => Car) => {
    setError('');
    try {
      const saved = await store.car(id);
      if (!saved) throw new Error('That car isn’t on the register any more.');
      const stale = saved.claim?.at !== car.claim?.at || saved.claim?.status !== car.claim?.status
        || saved.updatedAt !== car.updatedAt || saved.verdict?.at !== car.verdict?.at;
      if (stale) { setCar(saved); throw new Error('This car has changed since you opened it. Check it again, then decide.'); }
      const next = change(saved);
      await store.saveCar(next);
      setCar(next);
    } catch (e) { setError(errorText(e)); }
  };

  const decoded = readCommission(car.commission).best;
  const verdict = verdictOn(car);
  const worries = warnings(car);
  if (twin) worries.unshift(`Another car on the register has the same number: ${twin.commission}.`);
  if (!car.claim) worries.push('Nobody has given their details as the owner.');
  else if (!car.claim.memberNo) worries.push('The owner didn’t give a membership number.');
  if (photos.length === 0) worries.push('There are no photos to check the number against.');

  return (
    <article>
      <div class="title">
        <h1>Review {car.commission}</h1>
        <a href="#/registrar">Back to registrars</a>
      </div>
      <SignInNote />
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
      <p class="actions then"><a href={`#/car/${id}`}>Open the car’s page</a><a href={`#/edit/${id}`}>Edit details</a><a href={carEmail(car, true)}>Send this as an email</a></p>

      <section class="block">
        <h2>Owner</h2>
        {car.claim ? <ClaimReview key={`${car.claim.at} ${car.claim.status}`} car={car} decide={decide} /> : <p>Nobody has claimed this car.</p>}
      </section>

      <section class="block">
        <h2>Accept or reject this car</h2>
        {verdict ? (
          <>
            <div class={verdict.result === 'genuine' ? 'note fits' : 'note differs'}><VerdictText verdict={verdict} /></div>
            <div class="actions">
              {others.length > 0 && <a class="button" href={`#/review/${others[0].id}`}>Review the next car ({others.length} waiting)</a>}
              <button class="button quiet" onClick={() => decide(undoCar)}>Undo this decision</button>
            </div>
          </>
        ) : <DecisionForm owner={car.claim?.status === 'pending' ? car.claim.name : ''} onAccept={() => decide(acceptCar)} onReject={(reason) => decide((c) => rejectCar(c, reason))} />}
      </section>

    </article>
  );
}

function DecisionForm({ owner, onAccept, onReject }: { owner: string; onAccept: () => void; onReject: (reason: string) => void }) {
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  if (!rejecting) {
    return (
      <>
        <p>Accepting adds this car to the register{owner && <> and confirms <b>{owner}</b> as its owner</>}.</p>
        <div class="actions">
          <button class="button" onClick={onAccept}>Accept this car</button>
          <button class="button quiet" onClick={() => setRejecting(true)}>Reject this car</button>
        </div>
      </>
    );
  }
  return (
    <form class="form" noValidate onSubmit={(e) => {
      e.preventDefault();
      if (reason.trim()) { onReject(reason.trim()); return; }
      setError('Say why you’re rejecting the car.');
      document.getElementById('car-reason')?.focus();
    }}>
      <div class="field">
        <label for="car-reason">Why are you rejecting it?</label>
        <textarea id="car-reason" rows={3} value={reason} aria-describedby="car-reason-hint" onInput={(e) => setReason(e.currentTarget.value)} />
        <p class="hint" id="car-reason-hint">Say what to correct. This appears on the car’s page, so leave out anyone’s contact details.</p>
      </div>
      {error && <p class="error" role="alert">{error}</p>}
      <div class="actions"><button class="button danger">Reject this car</button><button type="button" class="link" onClick={() => { setRejecting(false); setError(''); }}>Cancel</button></div>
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
        {claim.contact && <div><dt>Email or phone</dt><dd>{claim.contact}</dd></div>}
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
