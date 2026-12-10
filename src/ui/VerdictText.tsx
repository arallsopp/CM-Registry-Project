import type { Verdict } from '../store/types';
import { longDate } from './dates';

export function VerdictText({ verdict }: { verdict: Verdict }) {
  const on = longDate(verdict.at);
  return (
    <>
      <p><b>A registrar {verdict.result === 'genuine' ? 'accepted' : 'rejected'} this car{on && ` on ${on}`}.</b></p>
      {verdict.note && <p class="said">{verdict.note}</p>}
    </>
  );
}
