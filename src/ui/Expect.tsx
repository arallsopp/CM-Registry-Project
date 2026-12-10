import { useState } from 'preact/hooks';
import { about, checkFit, expected, FACETS, MODELS, questions, type Choices, type Facet } from '../domain/expect';

export function Expect({ params }: { params: URLSearchParams }) {
  const [model, setModel] = useState(MODELS.includes(params.get('model') ?? '') ? params.get('model')! : '');
  const [choices, setChoices] = useState<Choices>(() => {
    const start: Choices = {};
    // Skip anything in the address that doesn't go together.
    for (const f of Object.keys(FACETS) as Facet[]) {
      const x = params.get(f);
      if (x && questions(params.get('model') ?? '', start).find((q) => q.facet === f)?.options.includes(x)) start[f] = x;
    }
    return start;
  });
  const [typed, setTyped] = useState('');

  const remember = (m: string, c: Choices) => {
    setModel(m);
    setChoices(c);
    const q = new URLSearchParams(m ? { model: m, ...c } : {}).toString();
    history.replaceState(null, '', q ? `#/number?${q}` : '#/number');
  };
  const choose = (f: Facet, value: string) => {
    const next = { ...choices };
    if (value) next[f] = value; else delete next[f];
    remember(model, next);
  };

  const asks = model ? questions(model, choices) : [];
  const result = model ? expected(model, choices) : null;
  const info = model ? about(model) : null;
  const fit = model && typed.trim().length > 2 ? checkFit(model, choices, typed) : null;
  const picked = Object.keys(choices).length > 0;

  return (
    <>
      <h1>What should my number look like?</h1>
      <p>Choose what you know about the car. Leave the rest as “Not sure”.</p>
      <div class="pair choices">
        <div class="field">
          <label for="model">Model</label>
          <select id="model" value={model} onChange={(e) => remember(e.currentTarget.value, {})}>
            <option value="">Choose a model</option>
            {MODELS.map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
        </div>
        {asks.map(({ facet, options }) => (
          <div class="field" key={`${model}-${facet}`}>
            <label for={facet}>{FACETS[facet]}</label>
            <select id={facet} value={choices[facet] ?? ''} onChange={(e) => choose(facet, e.currentTarget.value)}>
              <option value="">Not sure</option>
              {options.map((o) => <option key={o} value={o}>{o}</option>)}
            </select>
          </div>
        ))}
      </div>
      {picked && <p><button class="link" onClick={() => remember(model, {})}>Clear my answers</button></p>}

      {result && info && (
        <>
          <section class="block">
            <h2>{result.patterns.length === 1 ? 'It should look like this' : `It should look like one of these ${result.patterns.length}`}</h2>
            {result.patterns.length > 2 && <p>Answer more of the questions above to narrow it down.</p>}
            {result.patterns.map((p) => (
              <div class="plate" key={p.label + p.parts[0].text}>
                <i class="rivet tl" /><i class="rivet tr" /><i class="rivet bl" /><i class="rivet br" />
                <div class="plate-head">
                  <span class="plate-label">{p.label}</span>
                  <strong class={p.plate.length > 11 ? 'stamp long' : 'stamp'} aria-hidden="true">{p.plate}</strong>
                </div>
                <p class="gist">{p.gist}</p>
                <details open={result.patterns.length < 3} key={String(result.patterns.length < 3)}>
                  <summary>What each part means</summary>
                  <dl class="parts">{p.parts.map((x) => <div key={x.text + x.meaning}><dt>{x.text}</dt><dd>{x.meaning}</dd></div>)}</dl>
                </details>
              </div>
            ))}
            {result.notes.map((n) => <p class="note" key={n}>{n}</p>)}
          </section>

          <section class="block">
            <h2>Where to find it</h2>
            <p>It varies, try these places, or ask a registrar.</p>
            <ul class="plain">{info.places.map((x) => <li key={x}>{x}</li>)}</ul>
            <p class="then">Other numbers on the car are easy to mistake for it:</p>
            <ul class="plain">{info.notThis.map((n) => <li key={n}>{n}</li>)}</ul>
          </section>

          <section class="block">
            <h2><label for="mine">Check yours against it</label></h2>
            <input id="mine" class="stamp" value={typed} onInput={(e) => setTyped(e.currentTarget.value)}
              autocomplete="off" autocapitalize="characters" spellcheck={false} />
            <div aria-live="polite" class="fit">
              {fit && (
                <div class={`note ${fit.verdict}`}>
                  <p><b>{fit.verdict === 'fits' ? `${fit.reads} fits.` : fit.verdict === 'differs' ? `${fit.reads} doesn’t match your answers.` : 'We can’t match that number.'}</b></p>
                  {fit.messages.map((m) => <p key={m}>{m}</p>)}
                  {fit.verdict === 'differs' && <p>Check your answers and the plate. If it still doesn’t match, ask a registrar. Cars get changed over the years, so this doesn’t mean anything is wrong.</p>}
                  {fit.reads && <p><a href={`#/?q=${encodeURIComponent(fit.reads)}`}>Look up {fit.reads}</a></p>}
                </div>
              )}
            </div>
          </section>
        </>
      )}
    </>
  );
}
