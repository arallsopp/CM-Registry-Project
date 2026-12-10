import { useEffect, useState } from 'preact/hooks';
import { readCommission } from '../domain/commission';
import { exportBackup, importBackup } from '../store/backup';
import type { Car } from '../store/types';
import { errorText, store } from './context';

export function Registrar() {
  const [cars, setCars] = useState<Car[]>([]);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const load = () => store.cars().then(setCars);
  const attempt = async (work: () => Promise<unknown>) => {
    setError(''); setMessage('');
    try { await work(); await load(); } catch (e) { setError(errorText(e)); }
  };
  useEffect(() => { void attempt(load); }, []);

  const pending = cars.filter((c) => c.claim?.status === 'pending');
  const unsure = cars.filter((c) => !readCommission(c.commission).best?.inRange);
  const decide = (car: Car, ok: boolean) => attempt(() => store.saveCar({
    ...car, claim: ok && car.claim ? { ...car.claim, status: 'confirmed' } : null, updatedAt: new Date().toISOString(),
  }));
  const download = () => attempt(async () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(await exportBackup(store));
    a.download = `tr-register-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  });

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
        {pending.length === 0 ? <p>No claims are waiting.</p> : (
          <ul class="queue">
            {pending.map((c) => (
              <li key={c.id}>
                <div><a href={`#/car/${c.id}`}><b>{c.commission}</b></a>
                  <span class="sub">{[c.claim!.name, c.claim!.memberNo && `member ${c.claim!.memberNo}`, c.claim!.contact].filter(Boolean).join(', ')}</span></div>
                <div class="actions">
                  <button class="button" onClick={() => decide(c, true)} aria-label={`Confirm claim on ${c.commission}`}>Confirm</button>
                  <button class="button quiet" onClick={() => decide(c, false)} aria-label={`Reject claim on ${c.commission}`}>Reject</button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section class="block">
        <h2>Numbers to check</h2>
        {unsure.length === 0 ? <p>Every number on the register decodes.</p> : (
          <ul class="queue">
            {unsure.map((c) => <li key={c.id}><div><a href={`#/car/${c.id}`}><b>{c.commission}</b></a><span class="sub">Typed as “{c.commissionTyped}”</span></div></li>)}
          </ul>
        )}
      </section>

      <section class="block">
        <h2>Move the register between devices</h2>
        <p>Save everything to a file, then load it on another device. Loading adds to what’s there and keeps the newer version of each car. The file includes owners’ contact details, so share it with care.</p>
        <div class="actions">
          <button class="button" onClick={download} disabled={cars.length === 0}>Save register file</button>
          <label class="button quiet">Load register file
            <input class="unseen" type="file" accept="application/json,.json" onChange={(e) => {
              const el = e.currentTarget;
              const f = el.files?.[0];
              if (f) void attempt(async () => {
                const r = await importBackup(store, await f.text());
                setMessage(`Loaded. ${r.added} added, ${r.updated} updated, ${r.unchanged} already up to date, ${r.photos} new photos.`);
              }).finally(() => { el.value = ''; });
            }} />
          </label>
        </div>
        <p role="status">{message}</p>
      </section>
    </>
  );
}
