import type { Decoded } from '../domain/commission';
import { explain } from '../domain/explain';
import type { Verdict } from '../store/types';
import { VerdictText } from './VerdictText';

const BASIS = { general: 'General knowledge, not checked against a source.', worked: 'Our interpretation.' };

export function HowWeKnow({ decoded, verdict }: { decoded: Decoded; verdict?: Verdict | null }) {
  const steps = explain(decoded);
  if (!steps.length) return null;
  return (
    <details class="why">
      <summary>How do we know?</summary>
      <ul>
        {steps.map((s) => (
          <li key={s.text}>
            {s.text}
            {(s.sources.length > 0 || s.basis) && (
              <span class="sub">
                {s.basis && `${BASIS[s.basis]} `}
                {s.sources.length > 0 && <>Source: {s.sources.map((x, i) => <>{i > 0 && ', '}<a href={x.url} target="_blank" rel="noopener">{x.name}</a></>)}</>}
              </span>
            )}
          </li>
        ))}
      </ul>
      {verdict ? <VerdictText verdict={verdict} /> : <p>No registrar has confirmed this yet.</p>}
    </details>
  );
}
