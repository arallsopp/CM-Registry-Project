import { readCommission } from '../domain/commission';
import type { Access } from '../store/access';
import { carStatus, decidedAt, rejectionReason, verdictOn } from '../store/decisions';
import type { Car, Photo } from '../store/types';
import { BlobImage } from './BlobImage';
import { CarDetails } from './CarDetails';
import { longDate } from './dates';
import { Plate } from './Plate';
import { JoinNote } from './WhyRegister';

interface Props { car: Car; photos: Photo[]; title: string; access: Access; role: string; mine: boolean; error: string; onClaim: () => void; onWithdraw: () => void }

/** A car that isn't the viewer's: everything its owner has published, or only that it's known. */
export function OtherCar({ car, photos, title, access, role, mine, error, onClaim, onWithdraw }: Props) {
  const d = readCommission(car.commission).best;
  const verdict = verdictOn(car);
  const published = access === 'published';
  const when = longDate(decidedAt(car));
  return (
    <article>
      <h1>{title}</h1>
      {error && <p class="error" role="alert">{error}</p>}
      {published ? (
        <>
          <p class="note fits">This car is on the register, and its owner has chosen to show it to members.</p>
          {photos.length > 0 && <section class="photos" aria-label="Photographs">{photos.map((p, i) => <figure key={p.id}><BlobImage blob={p.blob} alt={`${title}, photo ${i + 1}`} /></figure>)}</section>}
          {d ? <Plate decoded={d} verdict={verdict && { ...verdict, note: '' }} /> : <p class="note">We can’t decode <b>{car.commission}</b>.</p>}
          <CarDetails car={{ ...car, notes: '', road: undefined }} />
        </>
      ) : carStatus(car) === 'accepted'
        ? <p class="note fits"><b>This is a known car.</b> It’s on the register.{role === 'member' && !mine && ' Its details haven’t been published.'}</p>
        : <p class="note"><b>This is a known car.</b> It isn’t on the register yet, as a registrar needs to check it.</p>}

      {role === 'visitor' ? <JoinNote /> : (
        <section class="block">
          <h2>Ownership</h2>
          {mine && car.claim!.status === 'pending' ? (
            <><p>You’ve claimed this car. You’ll see its details once a registrar confirms that it’s yours.</p><button class="button quiet" onClick={onWithdraw}>Withdraw claim</button></>
          ) : mine && car.claim!.status === 'rejected' ? (
            <>
              <div class="note differs"><p><b>A registrar rejected your claim{when && ` on ${when}`}.</b></p>{rejectionReason(car) && <p class="said">{rejectionReason(car)}</p>}</div>
              <button class="button" onClick={onClaim}>Claim it again</button>
            </>
          ) : car.claim && car.claim.status !== 'rejected' ? <p>Another member has claimed this car. If it’s yours now, ask a registrar to release it.</p>
            : <><p>Nobody owns this car on the register.</p><button class="button" onClick={onClaim}>This is my car</button></>}
        </section>
      )}
    </article>
  );
}
