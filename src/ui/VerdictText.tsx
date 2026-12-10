import type { Verdict } from '../store/types';
import { longDate } from './dates';

export function VerdictText({ verdict }: { verdict: Verdict }) {
  const on = longDate(verdict.at);
  return (
    <>
      <p><b>A registrar checked this number{on && ` on ${on}`}. {verdict.result === 'genuine' ? 'It’s genuine.' : 'It needs correcting.'}</b></p>
      {verdict.note && <p class="said">{verdict.note}</p>}
    </>
  );
}
