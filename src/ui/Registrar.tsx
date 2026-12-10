import { useEffect, useState } from 'preact/hooks';
import { readCommission } from '../domain/commission';
import { download } from '../download';
import { exportBackup } from '../store/backup';
import { needsChecking, verdictOn } from '../store/decisions';
import type { Car } from '../store/types';
import { errorText, store } from './context';
import { LoadFile } from './LoadFile';

function Queue({ cars, about }: { cars: Car[]; about: (c: Car) => string }) {
  return (
    <ul class="queue">
      {cars.map((c) => (
        <li key={c.id}>
          <div><b>{c.commission}</b><span class="sub">{about(c)}</span></div>
          <a class="button quiet" href={`#/review/${c.id}`} aria-label={`Review ${c.commission}`}>Review</a>
        </li>
      ))}
    </ul>
  );
}

const outcome = (c: Car) => [
  c.claim?.status === 'confirmed' && 'Owner confirmed',
  c.claim?.status === 'rejected' && 'Claim rejected',
  verdictOn(c)?.result === 'genuine' && 'Number is genuine',
  verdictOn(c)?.result === 'wrong' && 'Number needs correcting',
].filter(Boolean).join(', ');

export function Registrar() {
  const [cars, setCars] = useState<Car[]>([]);
  const [error, setError] = useState('');
  const attempt = async (work: () => Promise<unknown>) => {
    setError('');
    try { await work(); } catch (e) { setError(errorText(e)); }
  };
  const load = () => attempt(async () => setCars(await store.cars()));
  useEffect(() => { void load(); }, []);

  const pending = cars.filter((c) => c.claim?.status === 'pending');
  const unsure = cars.filter((c) => needsChecking(c, !!readCommission(c.commission).best?.inRange));
  const decided = cars.filter(outcome);
  const rest = cars.filter((c) => !pending.includes(c) && !unsure.includes(c) && !decided.includes(c));
  const save = () => attempt(async () => download(await exportBackup(store), `tr-register-${new Date().toISOString().slice(0, 10)}.json`));

  return (
    <>
      <h1>For registrars</h1>
      <p class="note">There’s no sign-in yet, so anyone using this device can see this page.</p>
      {error && <p class="error" role="alert">{error}</p>}

      <section class="block">
        <h2>Check a spreadsheet</h2>
        <p>Find typing slips, duplicates and mismatches in a list you already keep. The file stays on this device.</p>
        <a class="button" href="#/check">Check a spreadsheet</a>
      </section>

      <section class="block">
        <h2>Claims to check</h2>
        {pending.length === 0 ? <p>No claims are waiting.</p>
          : <Queue cars={pending} about={(c) => [c.claim!.name, c.claim!.memberNo && `member ${c.claim!.memberNo}`].filter(Boolean).join(', ')} />}
      </section>

      <section class="block">
        <h2>Numbers to check</h2>
        {unsure.length === 0 ? <p>No numbers need checking.</p>
          : <Queue cars={unsure} about={(c) => `Typed as “${c.commissionTyped}”${verdictOn(c) ? '. Needs correcting' : ''}`} />}
      </section>

      {decided.length > 0 && (
        <section class="block">
          <h2>Already decided</h2>
          <p>Open one to change your mind, or to send the decision to the member.</p>
          <Queue cars={decided} about={outcome} />
        </section>
      )}

      {rest.length > 0 && (
        <section class="block">
          <h2>Other cars</h2>
          <Queue cars={rest} about={(c) => c.registration} />
        </section>
      )}

      <section class="block">
        <h2>Move the register between devices</h2>
        <p>Save everything to a file, then load it on another device. You can also load a car that a member has sent you. Loading adds to what’s there and keeps the newer version of each car, along with registrars’ decisions. Files include owners’ contact details, so share them with care.</p>
        <div class="actions">
          <button class="button" onClick={save} disabled={cars.length === 0}>Save register file</button>
          <LoadFile label="Load register file" onLoaded={load} />
        </div>
      </section>
    </>
  );
}
