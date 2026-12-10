import { useMemo, useState } from 'preact/hooks';
import { decodeFile, parseCsv, writeCsv, type Table } from '../domain/csv';
import { checkList, correctedRows, guessColumns, guessExtras, hasHeadings, ISSUES, SAMPLE, type Columns, type Extras, type IssueKind, type RowCheck } from '../domain/listCheck';
import { download } from '../download';
import { planImport } from '../store/listImport';
import type { Car } from '../store/types';
import { errorText, store } from './context';

interface Work {
  name: string;
  table: Table;
  headings: boolean;
  cols: Columns;
  extras: Extras;
  accepted: Map<number, string>;
}
/** Kept in memory only, so looking at another page doesn't lose someone's decisions. */
let kept: Work | null = null;

const PAGE = 50;
const MAX_BYTES = 20_000_000;

/** Check a spreadsheet, then add its cars to the register. */
export function ListCheck({ cars, onImported }: { cars: Car[]; onImported: () => Promise<void> }) {
  const [work, setWorkState] = useState<Work | null>(kept);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<IssueKind | 'all'>('all');
  const [limit, setLimit] = useState(PAGE);
  const setWork = (w: Work | null) => { kept = w; setWorkState(w); };

  const open = (name: string, text: string) => {
    const table = parseCsv(text);
    if (!table.rows.some((r) => r.some((c) => c.trim()))) throw new Error('That file is empty.');
    const headings = hasHeadings(table.rows);
    setFilter('all');
    setLimit(PAGE);
    setWork({ name, table, headings, cols: guessColumns(table.rows, headings), extras: guessExtras(table.rows, headings), accepted: new Map() });
  };
  const choose = async (file: File) => {
    setError('');
    try {
      if (file.size > MAX_BYTES) throw new Error('That file is too big to check here.');
      open(file.name, decodeFile(new Uint8Array(await file.arrayBuffer())));
    } catch (e) { setError(errorText(e)); }
  };

  const { table, cols, headings } = work ?? {};
  const checks = useMemo(
    () => (table && cols && cols.number >= 0 ? checkList(table.rows, cols, !!headings) : []),
    [table, cols, headings],
  );

  return (
    <>
      <h2>Import from a CSV file</h2>
      <p>Choose a list you already keep. We’ll look for typing slips, duplicates and numbers that don’t suit the car, then you can add the cars to the register.</p>
      <div class="actions">
        <label class="button">{work ? 'Choose another CSV file' : 'Choose a CSV file'}
          <input class="unseen" type="file" accept=".csv,.txt,.tsv,text/csv,text/plain" onChange={(e) => {
            const el = e.currentTarget;
            const f = el.files?.[0];
            if (f) void choose(f).finally(() => { el.value = ''; });
          }} />
        </label>
        <button class="button quiet" onClick={() => { setError(''); open('Made-up cars', SAMPLE); }}>Try it with made-up cars</button>
        <button class="link" onClick={() => download(new Blob([SAMPLE], { type: 'text/csv' }), 'sample-cars.csv')}>Download a sample spreadsheet</button>
      </div>
      {error && <p class="error then" role="alert">{error}</p>}
      {work && <Setup work={work} onChange={(w) => { setLimit(PAGE); setWork(w); }} />}
      {work && work.cols.number < 0 && <p class="note">Choose the column that holds the commission number or VIN.</p>}
      {work && checks.length > 0 && (
        <Results work={work} checks={checks} filter={filter} limit={limit}
          onFilter={(f) => { setFilter(f); setLimit(PAGE); }} onMore={() => setLimit(limit + PAGE)}
          onAccept={(accepted) => setWork({ ...work, accepted })}>
          <AddCars key={work.name} work={work} checks={checks} cars={cars} onImported={onImported} />
        </Results>
      )}
    </>
  );
}

function Setup({ work, onChange }: { work: Work; onChange: (w: Work) => void }) {
  const { rows } = work.table;
  const width = Math.max(...rows.slice(0, 100).map((r) => r.length));
  const names = Array.from({ length: width }, (_, i) => (work.headings && rows[0][i]?.trim()) || `Column ${i + 1}`);
  const options = (none: string) => [<option key="none" value="-1">{none}</option>, ...names.map((n, i) => <option key={i} value={String(i)}>{n}</option>)];
  const pickExtra = (key: keyof Extras, label: string) => (
    <div class="field">
      <label for={`col-${key}`}>{label}</label>
      <select id={`col-${key}`} value={String(work.extras[key])} onChange={(e) => onChange({ ...work, extras: { ...work.extras, [key]: Number(e.currentTarget.value) } })}>
        {options('Not in this list')}
      </select>
    </div>
  );
  const pick = (key: keyof Columns, label: string, none: string) => (
    <div class="field">
      <label for={`col-${key}`}>{label}</label>
      <select id={`col-${key}`} value={String(work.cols[key])}
        onChange={(e) => onChange({ ...work, cols: { ...work.cols, [key]: Number(e.currentTarget.value) }, accepted: new Map() })}>
        {options(none)}
      </select>
    </div>
  );
  return (
    <section class="block">
      <h2>{work.name}</h2>
      <div class="pair">
        {pick('number', 'Commission number or VIN', 'Choose a column')}
        {pick('model', 'Model', 'Not in this list')}
        {pick('year', 'Year', 'Not in this list')}
        {pickExtra('owner', 'Owner’s name')}
        {pickExtra('memberNo', 'Membership number')}
        {pickExtra('registration', 'Numberplate')}
        {pickExtra('engine', 'Engine number')}
        {pickExtra('colour', 'Colour')}
      </div>
      <label class="tick">
        <input type="checkbox" checked={work.headings} onChange={(e) => onChange({ ...work, headings: e.currentTarget.checked, accepted: new Map() })} />
        The first row is headings
      </label>
    </section>
  );
}

function AddCars({ work, checks, cars, onImported }: { work: Work; checks: RowCheck[]; cars: Car[]; onImported: () => Promise<void> }) {
  const [done, setDone] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const plan = useMemo(() => planImport(work.name, work.table.rows, work.extras, checks, work.accepted, cars), [work, checks, cars]);
  const total = plan.accepted.length + plan.waiting.length;
  const n = (x: number, one: string) => `${x} ${one}${x === 1 ? '' : 's'}`;

  const add = async () => {
    if (busy) return;
    setBusy(true); setError('');
    try {
      await store.saveAll([...plan.accepted, ...plan.waiting], []);
      await onImported();
      setDone(`${n(total, 'car')} added: ${plan.accepted.length} accepted, ${plan.waiting.length} waiting for review.`);
    } catch (e) { setError(errorText(e)); } finally { setBusy(false); }
  };

  return (
    <div class="import">
      <h3>Add to the register</h3>
      {done && <p class="note fits" role="status">{done} <a href="#/registrar">Review cars</a></p>}
      {total > 0 ? (
        <>
          <ul class="plain">
            {plan.accepted.length > 0 && <li>{n(plan.accepted.length, 'car')} with no problems will be accepted, and any owner listed will be confirmed.</li>}
            {plan.waiting.length > 0 && <li>{n(plan.waiting.length, 'car')} with something to check will wait for review.</li>}
            {plan.repeats > 0 && <li>{n(plan.repeats, 'row')} will be left out, as the car is already on the register or earlier in the list.</li>}
            {plan.noNumber > 0 && <li>{n(plan.noNumber, 'row')} without a number will be left out.</li>}
          </ul>
          <button class="button then" onClick={add} disabled={busy}>Add {n(total, 'car')}</button>
        </>
      ) : !done && <p>There’s nothing new to add. Every car here is already on the register, or has no number.</p>}
      {error && <p class="error then" role="alert">{error}</p>}
    </div>
  );
}

interface ResultsProps {
  children: preact.ComponentChildren;
  work: Work; checks: RowCheck[]; filter: IssueKind | 'all'; limit: number;
  onFilter: (f: IssueKind | 'all') => void; onMore: () => void; onAccept: (m: Map<number, string>) => void;
}
function Results({ work, checks, filter, limit, onFilter, onMore, onAccept, children }: ResultsProps) {
  const problems = checks.filter((c) => c.issues.length);
  const count = (k: IssueKind) => problems.filter((c) => c.issues.some((i) => i.kind === k)).length;
  const kinds = (Object.keys(ISSUES) as IssueKind[]).filter((k) => count(k) > 0);
  const active = filter === 'all' || kinds.includes(filter) ? filter : 'all';
  const shown = active === 'all' ? problems : problems.filter((c) => c.issues.some((i) => i.kind === active));
  // Only offer to fix in bulk where there's a single likely answer.
  const easy = checks.filter((c) => c.suggestions.length === 1 && c.issues.some((i) => i.kind === 'typo') && !work.accepted.has(c.index));
  const accept = (index: number, value: string | null) => {
    const next = new Map(work.accepted);
    if (value === null) next.delete(index); else next.set(index, value);
    onAccept(next);
  };
  const save = () => {
    const rows = correctedRows(work.table.rows, work.cols, work.headings, checks, work.accepted);
    download(new Blob([writeCsv({ ...work.table, rows })], { type: 'text/csv' }), `${work.name.replace(/\.\w+$/, '')} checked.csv`);
  };
  const n = (x: number, one: string, many = `${one}s`) => `${x} ${x === 1 ? one : many}`;

  return (
    <section class="block">
      <h2>{n(checks.length, 'car')} checked</h2>
      <p>{problems.length === 0 ? 'No problems found.' : `${checks.length - problems.length} look fine, and ${problems.length} ${problems.length === 1 ? 'needs' : 'need'} a look.${kinds.length > 1 ? ' A car can be in more than one group.' : ''}`}</p>
      {problems.length > 0 && (
        <div class="filters" role="group" aria-label="Show">
          <button aria-pressed={active === 'all'} onClick={() => onFilter('all')}>All <b>{problems.length}</b></button>
          {kinds.map((k) => <button key={k} aria-pressed={active === k} onClick={() => onFilter(k)}>{ISSUES[k]} <b>{count(k)}</b></button>)}
        </div>
      )}
      <div class="actions">
        {easy.length > 1 && (
          <button class="button quiet" onClick={() => onAccept(new Map([...work.accepted, ...easy.map((c) => [c.index, c.suggestions[0]] as const)]))}>
            Accept all {easy.length} likely typos
          </button>
        )}
        <button class="button quiet" onClick={save}>Download checked copy</button>
        <span class="sub" role="status">{work.accepted.size ? `${n(work.accepted.size, 'correction')} accepted` : ''}</span>
      </div>
      {children}
      <ul class="rows">
        {shown.slice(0, limit).map((c) => {
          const fix = work.accepted.get(c.index);
          return (
            <li key={c.index}>
              <div class="row-head">
                <span class="sub">Row {c.index + 1}{c.recorded && `, ${c.recorded}`}</span>
                <b class="stamp">{c.typed || 'Blank'}</b>
              </div>
              {c.issues.map((i) => <p key={i.message}>{i.message}</p>)}
              {fix !== undefined
                ? <p class="accepted">Will change to <b>{fix}</b>. <button class="link" onClick={() => accept(c.index, null)} aria-label={`Undo change to row ${c.index + 1}`}>Undo</button></p>
                : c.suggestions.length > 0 && (
                  <div class="actions">{c.suggestions.map((s) => <button key={s} class="button quiet" onClick={() => accept(c.index, s)}>Change to {s}</button>)}</div>
                )}
            </li>
          );
        })}
      </ul>
      {shown.length > limit && <button class="button quiet" onClick={onMore}>Show more ({shown.length - limit} left)</button>}
    </section>
  );
}
