import { useMemo, useState } from 'preact/hooks';
import { decodeFile, parseCsv, writeCsv, type Table } from '../domain/csv';
import { checkList, correctedRows, guessColumns, hasHeadings, ISSUES, SAMPLE, type Columns, type IssueKind, type RowCheck } from '../domain/listCheck';
import { download } from '../download';
import { errorText } from './context';

interface Work {
  name: string;
  table: Table;
  headings: boolean;
  cols: Columns;
  accepted: Map<number, string>;
}
/** Kept in memory only, so looking at another page doesn't lose someone's decisions. Never saved. */
let kept: Work | null = null;

const PAGE = 50;
const MAX_BYTES = 20_000_000;

export function ListCheck() {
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
    setWork({ name, table, headings, cols: guessColumns(table.rows, headings), accepted: new Map() });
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
      <h1>Check a spreadsheet</h1>
      <p>Find typing slips, duplicates and numbers that don’t suit the car. Your file stays on this device: nothing is uploaded or saved.</p>
      <div class="actions">
        <label class="button">{work ? 'Choose another CSV file' : 'Choose a CSV file'}
          <input class="unseen" type="file" accept=".csv,.txt,.tsv,text/csv,text/plain" onChange={(e) => {
            const el = e.currentTarget;
            const f = el.files?.[0];
            if (f) void choose(f).finally(() => { el.value = ''; });
          }} />
        </label>
        <button class="button quiet" onClick={() => { setError(''); open('Made-up cars', SAMPLE); }}>Try it with made-up cars</button>
        <button class="link" onClick={() => download(new Blob([SAMPLE], { type: 'text/csv' }), 'made-up-cars.csv')}>Download the made-up cars</button>
      </div>
      {error && <p class="error then" role="alert">{error}</p>}
      {work && <Setup work={work} onChange={(w) => { setLimit(PAGE); setWork(w); }} />}
      {work && work.cols.number < 0 && <p class="note">Choose the column that holds the commission number or VIN.</p>}
      {work && checks.length > 0 && (
        <Results work={work} checks={checks} filter={filter} limit={limit}
          onFilter={(f) => { setFilter(f); setLimit(PAGE); }} onMore={() => setLimit(limit + PAGE)}
          onAccept={(accepted) => setWork({ ...work, accepted })} />
      )}
    </>
  );
}

function Setup({ work, onChange }: { work: Work; onChange: (w: Work) => void }) {
  const { rows } = work.table;
  const width = Math.max(...rows.slice(0, 100).map((r) => r.length));
  const names = Array.from({ length: width }, (_, i) => (work.headings && rows[0][i]?.trim()) || `Column ${i + 1}`);
  const pick = (key: keyof Columns, label: string, none: string) => (
    <div class="field">
      <label for={`col-${key}`}>{label}</label>
      <select id={`col-${key}`} value={String(work.cols[key])}
        onChange={(e) => onChange({ ...work, cols: { ...work.cols, [key]: Number(e.currentTarget.value) }, accepted: new Map() })}>
        <option value="-1">{none}</option>
        {names.map((n, i) => <option key={i} value={String(i)}>{n}</option>)}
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
      </div>
      <label class="tick">
        <input type="checkbox" checked={work.headings} onChange={(e) => onChange({ ...work, headings: e.currentTarget.checked, accepted: new Map() })} />
        The first row is headings
      </label>
    </section>
  );
}

interface ResultsProps {
  work: Work; checks: RowCheck[]; filter: IssueKind | 'all'; limit: number;
  onFilter: (f: IssueKind | 'all') => void; onMore: () => void; onAccept: (m: Map<number, string>) => void;
}
function Results({ work, checks, filter, limit, onFilter, onMore, onAccept }: ResultsProps) {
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
        <button class="button" onClick={save}>Download checked copy</button>
        <span class="sub" role="status">{work.accepted.size ? `${n(work.accepted.size, 'correction')} accepted` : ''}</span>
      </div>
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
