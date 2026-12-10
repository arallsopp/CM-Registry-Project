import { describe, expect, it } from 'vitest';
import { decodeFile, parseCsv, writeCsv } from '../src/domain/csv';
import { checkList, correctedRows, guessColumns, hasHeadings, readModel, readYear, SAMPLE, type IssueKind } from '../src/domain/listCheck';
import { readCommission } from '../src/domain/commission';
import { explain } from '../src/domain/explain';
import { samples } from '../src/domain/expect';

const C = { number: 0, model: 1, year: 2 };
const check = (...rows: string[][]) => checkList(rows, C, false);
const kinds = (r: string[]) => check(r)[0].issues.map((i) => i.kind);

describe('CSV', () => {
  it('reads quotes, line endings and delimiters', () => {
    expect(parseCsv('a,"b, ""c""\nd"\r\n1,2\n').rows).toEqual([['a', 'b, "c"\nd'], ['1', '2']]);
    expect(parseCsv('﻿a;b\n1,5;2').rows).toEqual([['a', 'b'], ['1,5', '2']]);
    expect(parseCsv('a,b\n1,').rows).toEqual([['a', 'b'], ['1', '']]);
    expect(parseCsv('').rows).toEqual([]);
  });
  it('writes back exactly what it read', () => {
    const t = { delimiter: ';', rows: [['a;b', 'say "hi"'], ['two\nlines', '+44 1234']] };
    expect(parseCsv(writeCsv(t))).toEqual(t);
  });
  it('copes with Excel', () => {
    expect(decodeFile(new Uint8Array([67, 111, 117, 112, 0xe9]))).toBe('Coupé');
    expect(() => decodeFile(new Uint8Array([0x50, 0x4b, 3, 4]))).toThrow(/Save As/);
  });
});

describe('finding the columns', () => {
  it('goes by heading, then by content', () => {
    const rows = parseCsv(SAMPLE).rows;
    expect(hasHeadings(rows)).toBe(true);
    expect(guessColumns(rows, true)).toEqual({ number: 2, model: 1, year: 4 });
    const bare = [['x', 'CP2727 O'], ['y', 'CP100']];
    expect(hasHeadings(bare)).toBe(false);
    expect(guessColumns(bare, false).number).toBe(1);
  });
  it('prefers the commission number to the chassis number', () =>
    expect(guessColumns([['Chassis', 'Commission No.'], ['1', '2']], true).number).toBe(1));
  it('reads models and years as people write them', () => {
    expect(['Triumph TR4a IRS', 'TR 6', 'tr-3A', 'TR250', 'TR6 PI', 'TR7 Sprint', 'Stag', 'TR3 Beta'].map(readModel))
      .toEqual(['TR4A', 'TR6', 'TR3A', 'TR250', 'TR6', 'TR7 Sprint', null, 'TR3']);
    expect(['1968', '01/08/68', 'Aug 1968', '68', '', 'n/a'].map(readYear)).toEqual([1968, 1968, 1968, 1968, null, null]);
  });
});

describe('checking a list', () => {
  it('passes good rows, however they are spaced', () => {
    for (const r of [['CP2727 O', 'TR5', '1968'], ['cp 2727-o', '', ''], ['TPZDV8AT204667', 'TR8', '1980'], ['CP25010', 'TR6', '1969'], ['CT2000', 'TR4', '1963']]) {
      expect(kinds(r), r.join()).toEqual([]);
    }
  });
  it.each<[string[], IssueKind[]]>([
    [['CP 2727 0', 'TR5', ''], ['typo']],
    [['CP2501O', '', ''], []],
    [['CP25010', 'TR5', ''], ['typo']],
    [['CTC58211', 'TR4', ''], ['mismatch']],
    [['CT18950', 'TR4', '1975'], ['mismatch']],
    [['CP9999', 'TR6', ''], ['range']],
    [['CD5110E', '', ''], ['unreadable']],
    [['TPAZDV8204667', '', ''], ['unreadable']],
    [['SATPV4581BA407609', '', ''], ['mismatch']],
    [['', 'TR6', ''], ['missing']],
  ])('%j gives %j', (row, want) => expect(kinds(row)).toEqual(want));
  it('uses the recorded model to settle an ambiguous number', () =>
    expect(check(['CP25010', 'TR5', ''])[0].suggestions).toEqual(['CP2501 O']));
  it('finds duplicates through typos and missing suffixes, and gives spreadsheet row numbers', () => {
    const r = check(['CP2727 O', '', ''], ['', '', ''], ['CP27270', '', ''], ['CP2727', '', '']);
    expect(r.map((x) => x.issues.at(-1)?.message)).toEqual([
      'Looks like the same car as rows 3, 4.', 'Looks like the same car as rows 1, 4.', 'Looks like the same car as rows 1, 3.']);
  });
  it('applies only accepted corrections and keeps everything else', () => {
    const rows = [['No', 'Owner'], ['CP 2727 0', 'A'], ['CP 2000 0', 'B'], [''], ['TS100']];
    const cols = { number: 0, model: -1, year: -1 };
    const out = correctedRows(rows, cols, true, checkList(rows, cols, true), new Map([[1, 'CP2727 O']]));
    expect(out[0].slice(0, 3)).toEqual(['No', 'Owner', 'Check result']);
    expect(out[1]).toEqual(['CP2727 O', 'A', 'Number corrected.', 'CP 2727 0', 'TR5', '1968']);
    expect(out[2].slice(0, 2)).toEqual(['CP 2000 0', 'B']);
    expect(out[3]).toEqual(['', '', '', '', '', '']);
    expect(out[4]).toEqual(['TS100', '', 'OK', '', 'TR2', '1954']);
  });
  it('finds every kind of problem in the sample', () => {
    const rows = parseCsv(SAMPLE).rows;
    const found = new Set(checkList(rows, guessColumns(rows, true), true).flatMap((c) => c.issues.map((i) => i.kind)));
    expect([...found].sort()).toEqual(['duplicate', 'mismatch', 'missing', 'range', 'typo', 'unreadable']);
  });
  it('is quick enough for a big list', () => {
    const rows = Array.from({ length: 10_000 }, (_, i) => [`CP${i + 1} O`, 'TR5', '1968']);
    const t = performance.now();
    expect(check(...rows)).toHaveLength(10_000);
    expect(performance.now() - t).toBeLessThan(5000);
  });
});

describe('how we know', () => {
  it('explains every number the decoder knows, with a source', () => {
    for (const { number } of samples()) {
      const steps = explain(readCommission(number).best!);
      expect(steps.some((s) => s.sources.length), number).toBe(true);
      expect(steps.map((s) => s.text).join(), number).not.toMatch(/undefined|: \.|: ,/);
      for (const s of steps) expect(s.sources.length > 0 || s.basis || number.length >= 14, `${number}: ${s.text}`).toBeTruthy();
    }
  });
  it('explains CP2727 O', () => {
    const text = explain(readCommission('CP2727 O').best!).map((s) => s.text).join(' ');
    expect(text).toMatch(/CP586 to CP3101 is listed as 1968 model year TR5/);
    expect(text).toMatch(/O at the end means factory overdrive/);
    expect(text).toMatch(/no L at the end/);
  });
  it('says so when no list includes a number', () =>
    expect(explain(readCommission('CP9999').best!)[0].text).toMatch(/no list we found/));
});
