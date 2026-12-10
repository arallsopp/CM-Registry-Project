import type { Decoded } from '../domain/commission';
import type { NearMiss } from '../domain/nearMiss';

const describe = (d: Decoded) => {
  const f = (label: string) => d.facts.find((x) => x.label === label)?.value;
  return [`${f('Model year')} ${d.model} ${f('Body')?.toLowerCase()}`, f('Market'), f('Steering')?.toLowerCase()].filter(Boolean).join(', ');
};

export function NearMissNote({ miss, onPick }: { miss: NearMiss; onPick: (vin: string) => void }) {
  return (
    <div class="note">
      <p>{miss.problem}</p>
      {miss.suggestions.length > 0 && (
        <>
          <p>Check the plate. It might be:</p>
          <ul>
            {miss.suggestions.map((d) => (
              <li key={d.canonical}><button type="button" class="link" onClick={() => onPick(d.canonical)}>{d.canonical}</button> ({describe(d)})</li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
