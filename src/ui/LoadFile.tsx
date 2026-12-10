import { useState } from 'preact/hooks';
import { importBackup, type ImportResult } from '../store/backup';
import { errorText, store } from './context';

function summary(r: ImportResult): string {
  const left = r.claimsLeftOut;
  return `Loaded. ${r.added} added, ${r.updated} updated, ${r.unchanged} already up to date, ${r.photos} new photos.${
    left ? ` ${left} ${left === 1 ? 'claim was' : 'claims were'} left out, because the car already has another claim.` : ''}`;
}

export function LoadFile({ label, onLoaded }: { label: string; onLoaded: () => void | Promise<unknown> }) {
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const load = async (f: File) => {
    setError(''); setMessage('');
    try {
      const result = await importBackup(store, await f.text());
      await onLoaded();
      setMessage(summary(result));
    } catch (e) { setError(errorText(e)); }
  };
  return (
    <>
      <label class="button quiet">{label}
        <input class="unseen" type="file" accept="application/json,.json,text/plain,.txt" onChange={(e) => {
          const el = e.currentTarget;
          const f = el.files?.[0];
          if (f) void load(f).finally(() => { el.value = ''; });
        }} />
      </label>
      <span class="loaded" role="status">{message}</span>
      {error && <p class="error loaded" role="alert">{error}</p>}
    </>
  );
}
