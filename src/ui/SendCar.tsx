import { useEffect, useState } from 'preact/hooks';
import { download } from '../download';
import { exportCar } from '../store/backup';
import { verdictOn } from '../store/decisions';
import type { Car, Photo } from '../store/types';
import { errorText } from './context';

// Chrome won't share .json files, so these go as text. Loading one only looks at what's inside.
const fileName = (car: Car) => `tr-register-${car.commission.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40)}.txt`;

function canShare(file: File): boolean {
  try { return !!navigator.share && !!navigator.canShare?.({ files: [file] }); } catch { return false; }
}

const size = (bytes: number) => (bytes < 950_000 ? `${Math.max(1, Math.round(bytes / 1000))} KB` : `${(bytes / 1e6).toFixed(1)} MB`);

/** Send one car as a file: to a registrar, or back to the person who claimed it. */
export function SendCar({ car, photos, to }: { car: Car; photos: Photo[]; to: 'registrar' | 'member' }) {
  const [open, setOpen] = useState(false);
  const [built, setBuilt] = useState<{ car: Car; photos: Photo[]; file: File } | null>(null);
  const [refused, setRefused] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  // Made ahead of the click, because browsers only open the share menu straight after one.
  useEffect(() => {
    if (!open) return;
    let wanted = true;
    setMessage(''); setError('');
    exportCar(car, photos).then(
      (blob) => { if (wanted) setBuilt({ car, photos, file: new File([blob], fileName(car), { type: 'text/plain' }) }); },
      (e) => { if (wanted) setError(errorText(e)); });
    return () => { wanted = false; };
  }, [open, car, photos]);

  const file = built && built.car === car && built.photos === photos ? built.file : null;
  const who = to === 'registrar' ? 'a registrar' : 'the member';
  if (!open) return <button class="button" onClick={() => setOpen(true)}>{to === 'registrar' ? 'Send to a registrar' : 'Send back to the member'}</button>;

  const sharing = !!file && !refused && canShare(file);
  const share = () => {
    setMessage(''); setError('');
    navigator.share({ files: [file!], title: `TR register: ${car.commission}` }).then(
      () => setMessage('Passed to the app you chose. Check there that it was sent.'),
      (e) => { if ((e as Error)?.name !== 'AbortError') { setRefused(true); setError('This device wouldn’t share the file. You can download it and email it instead.'); } });
  };
  const save = () => { download(file!, file!.name); setMessage(`Downloaded ${file!.name}.`); };

  return (
    <div class="send">
      <p><b>This will be shared:</b></p>
      <ul class="plain">
        <li>{car.commission}, and everything on this page about it, including any notes</li>
        <li>{photos.length === 0 ? 'No photos, as there aren’t any yet' : photos.length === 1 ? '1 photo' : `${photos.length} photos`}</li>
        <li>{car.claim ? 'The claim, with the claimant’s name, membership number, and email or phone' : 'No claim, as nobody has claimed it'}</li>
        {(verdictOn(car) || (car.claim && car.claim.status !== 'pending')) && <li>What a registrar has decided</li>}
      </ul>
      <p>No other cars are included. Anyone who gets the file can read all of it, so only send it to {who}.</p>
      {file && file.size > 18_000_000 && <p class="note">At {size(file.size)}, the file may be too big to email. Removing some photos will help.</p>}

      {!file ? !error && <p>Getting the file ready…</p> : (
        <>
          {!sharing && (
            <ol class="plain">
              <li>Download the file. It’s called <b>{file.name}</b> ({size(file.size)}).</li>
              <li>Start an email to {who}. {to === 'registrar' && 'We don’t have a registrar’s address to give you yet.'}</li>
              <li>Attach the file, which is usually in your Downloads, and send the email.</li>
            </ol>
          )}
          <div class="actions">
            {sharing ? <button class="button" onClick={share}>Share the file ({size(file.size)})</button> : <button class="button" onClick={save}>Download the file</button>}
            {sharing && <button class="link" onClick={save}>Download it instead</button>}
            <button class="link" onClick={() => setOpen(false)}>Close</button>
          </div>
        </>
      )}
      <p role="status" class="loaded">{message}</p>
      {error && <p class="error" role="alert">{error}</p>}
    </div>
  );
}
