import type { Decoded } from '../domain/commission';
import { HowWeKnow } from './HowWeKnow';

/** A decoded number, set out like the riveted plate it came from. */
export function Plate({ decoded }: { decoded: Decoded }) {
  return (
    <section class="plate" aria-label={`Decoded number ${decoded.canonical}`}>
      <i class="rivet tl" /><i class="rivet tr" /><i class="rivet bl" /><i class="rivet br" />
      <div class="plate-head">
        <span class="plate-label">{decoded.kind === 'vin' ? 'VIN' : 'Commission no.'}</span>
        <strong class={decoded.canonical.length > 11 ? 'stamp long' : 'stamp'}>{decoded.canonical}</strong>
      </div>
      <dl>
        {decoded.facts.map((f) => (
          <div key={f.label} class={f.label === 'Model' ? 'lead' : ''}><dt>{f.label}</dt><dd>{f.value}</dd></div>
        ))}
      </dl>
      {decoded.notes.length > 0 && <ul class="plate-notes">{decoded.notes.map((n) => <li key={n}>{n}</li>)}</ul>}
      <HowWeKnow decoded={decoded} />
    </section>
  );
}
