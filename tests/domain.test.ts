import { describe, expect, it } from 'vitest';
import { checkDigit, dorettiGuess, identifyOther, readCommission, tidyEngine } from '../src/domain/commission';
import { readNearMiss } from '../src/domain/nearMiss';
import { readRegistration } from '../src/domain/registration';
import { readPaint, readTrim } from '../src/domain/paint';
import { SERIES } from '../src/domain/series';

const best = (s: string) => readCommission(s).best;
const fact = (s: string, label: string) => best(s)?.facts.find((f) => f.label === label)?.value;

describe('commission numbers', () => {
  it('decodes the CP2727 O example as a 1968 RHD overdrive TR5', () => {
    expect(best('CP2727 O')?.canonical).toBe('CP2727 O');
    expect(fact('CP2727 O', 'Model')).toBe('TR5');
    expect(fact('CP2727 O', 'Model year')).toBe('1968');
    expect(fact('CP2727 O', 'Steering')).toBe('Right-hand drive');
    expect(fact('CP2727 O', 'Overdrive')).toBe('Fitted at the factory');
  });
  it.each([
    ['CP2727 0', 'CP2727 O'], ['cp27270', 'CP2727 O'], ['CP 2727-o', 'CP2727 O'], // zero for O
    ['CP25OO1', 'CP25001'], ['CC750l2 1', 'CC75012 L'], ['CF5OOO1U', 'CF50001 U'],
    ['T5 60123 LO', 'TS60123 LO'], ['TS 60123 L0', 'TS60123 LO'], ['TS601231O', 'TS60123 LO'],
    ['CTC 64SOO L', 'CTC64500 L'], ['CP 02727 O', 'CP2727 O'], ['ACI12345', 'ACL12345'],
    ['ACG1234O', 'ACG12340'], ['CF4874UO', 'CF4874 UO'],
  ])('reads %s as %s', (typed, want) => expect(best(typed)?.canonical).toBe(want));

  it('offers the other reading when a final 0 or 1 is truly ambiguous', () => {
    const r = readCommission('CP25010');
    expect(r.best?.canonical).toBe('CP25010');
    expect(r.alternatives.map((a) => a.canonical)).toContain('CP2501 O');
    expect(readCommission('CP2501 O').best?.canonical).toBe('CP2501 O');
  });
  it.each([
    ['TS1LO', 'TR2'], ['TS9000', 'TR3'], ['TS30000 L', 'TR3A'], ['TSF100', 'TR3B'], ['TCF2000', 'TR3B'], ['CT6716LO', 'TR4'],
    ['CTC72159LO', 'TR4A'], ['CT55000L', 'TR4A'], ['CD5228LO', 'TR250'], ['CP26000', 'TR6'], ['CR6701', 'TR6'],
    ['ACG10500F', 'TR7'], ['TCT100500UCF', 'TR7'], ['TCN160010UA', 'TR8'], ['TCV200500U', 'TR8'],
  ])('%s is a %s', (n, model) => expect(best(n)?.model).toBe(model));
  it('warns rather than rejects outside known ranges', () => {
    expect(best('CP9999')?.inRange).toBe(false);
    expect(best('CP9999')?.notes.join()).toMatch(/outside/);
  });
  it('keeps prefix-implied left-hand drive without a suffix', () => expect(fact('CD100', 'Steering')).toBe('Left-hand drive'));
  it.each([
    ['TS 69050 LCO', 'TS69050 LCO'], ['TSF/520-LCOO', 'TSF520 LCOO'], ['TSF523LC00', 'TSF523 LCOO'], ['TS64005CO', 'TS64005 CO'],
    ['T5 7O952 1C0', 'TS70952 LCO'],
  ])('reads %s as the Italia %s', (typed, want) => expect(best(typed)).toMatchObject({ canonical: want, model: 'Italia', inRange: true }));
  it('decodes an Italia', () => {
    expect([fact('TSF520 LCOO', 'Steering'), fact('TSF520 LCOO', 'Overdrive')]).toEqual(['Left-hand drive', 'Fitted at the factory']);
    expect([fact('TS64005 CO', 'Steering'), fact('TS64005 CO', 'Overdrive')]).toEqual(['Right-hand drive', 'Not recorded on the plate']);
    expect(best('TS64005 CO')?.warnings.join()).toMatch(/right-hand drive/);
    expect(best('TS30000 LCO')).toMatchObject({ model: 'Italia', inRange: false });
    expect(best('TS69050 LCO')?.identity).toBe(best('TS69050 L')?.identity);
  });
  it('knows the last TSF cars are Italias, whatever they end in', () => {
    expect(best('TSF520 L')).toMatchObject({ model: 'Italia', inRange: true });
    expect(best('TSF520')?.warnings.join()).toMatch(/expect CO/);
    expect(best('TSF500')?.model).toBe('TR3B');
  });
  it('reads a Doretti only when told it is one', () => {
    expect(best('1208')).toBeNull();
    expect(dorettiGuess('1208')).toBe('DORETTI 1208');
    expect([dorettiGuess('2727'), dorettiGuess('12080')]).toEqual([null, null]);
    expect(best('Swallow Doretti 12O8')).toMatchObject({ canonical: 'DORETTI 1208', model: 'Doretti', inRange: true });
    for (const n of ['999', '1276', '100-RH', 'SKD-146-X1']) expect(best(`Doretti ${n}`), n).toMatchObject({ model: 'Doretti', inRange: false });
    expect(best('Doretti 1275')?.inRange).toBe(true);
  });
  it.each(['', 'hello', '12345', 'CP', 'CPO'])('makes nothing of %j', (s) => expect(best(s)).toBeNull());
  it('has well-formed, non-overlapping ranges', () => {
    for (const s of SERIES) s.ranges.forEach((x, i) => {
      expect(x.from).toBeLessThanOrEqual(x.to);
      if (i) expect(x.from).toBeGreaterThan(s.ranges[i - 1].to);
    });
  });
});

describe('VINs', () => {
  it('reads the 14-character form', () => {
    expect(best('TPZDJ8AT200001')?.model).toBe('TR7');
    expect(fact('TPZDJ8AT200001', 'Market')).toBe('USA (California)');
    expect(fact('TPADJ7AA408534', 'Steering')).toBe('Right-hand drive');
    expect(best('TPVDV8AT2O5OO1')?.canonical).toBe('TPVDV8AT205001');
  });
  it('reads the 17-character form and its check digit', () => {
    expect(checkDigit('SATPV4580BA407609')).toBe('X');
    expect(best('SATPV458XBA407609')?.model).toBe('TR8');
    expect(best('SATPV458XBA407609')?.notes).toEqual([]);
    expect(best('SATPV4581BA407609')?.notes.join()).toMatch(/check digit/);
    expect(best('5ATPV458XBA4O76O9')?.canonical).toBe('SATPV458XBA407609');
  });
});

describe('VIN near misses', () => {
  const picks = (s: string) => readNearMiss(s)?.suggestions.map((d) => d.canonical);
  it('explains a misplaced and missing character, likeliest reading first', () => {
    expect(readNearMiss('TPAZDV8204667')?.problem).toMatch(/13 characters and should have 14/);
    expect(picks('TPAZDV8204667')).toEqual(['TPZDV8AT204667', 'TPADV8AT204667']);
  });
  it('handles a dropped, doubled or wrong character', () => {
    expect(picks('TPZDV8A204667')?.[0]).toBe('TPZDV8AT204667');
    expect(picks('TPZZDV8AT204667')?.[0]).toBe('TPZDV8AT204667');
    expect(picks('TPZXV8AT204667')).toContain('TPZDV8AT204667');
    expect(picks('SATPV48XBA407609')?.[0]).toBe('SATPV458XBA407609');
  });
  it('does not invent a serial number', () => expect(picks('TPZDV8AT20466')).toEqual([]));
  it.each(['TPZDV8AT204667', 'SATPV458XBA407609', 'CP2727 O', 'hello there you', 'TPZDV8'])('leaves %s alone', (s) =>
    expect(readNearMiss(s)).toBeNull());
});

describe('other numbers', () => {
  it('spots engine and body numbers', () => {
    expect(identifyOther('CP2700E')).toMatch(/engine/);
    expect(identifyOther('53876CC')).toMatch(/body/);
    expect(best('CP2700E')).toBeNull();
    expect(tidyEngine('cp 27OO e')).toBe('CP2700E');
  });
});

describe('registrations', () => {
  it('suggests corrections without applying them', () => {
    expect(readRegistration('ABC 12OH').suggestion).toBe('ABC 120H');
    expect(readRegistration('0VC 123').suggestion).toBe('OVC 123');
    // Could be KPL 120 or KPL 12D, so it must not guess.
    expect(readRegistration('KPL 12O').suggestion).toBeNull();
    expect(readRegistration('ABC 123D')).toEqual({ isUk: true, suggestion: null, issued: '1966' });
    expect(readRegistration('4XYZ-99871').suggestion).toBeNull();
    expect(readRegistration('').suggestion).toBeNull();
  });
});

describe('paint and trim', () => {
  it('names known codes and falls back to the family', () => {
    expect(readPaint('32')?.name).toBe('Signal Red');
    expect(readPaint('l9')?.name).toBe('New White');
    expect(readPaint('FAB')?.name).toBe('Inca Yellow');
    expect(readPaint('46')).toMatchObject({ name: 'A blue', certain: false });
    expect(readPaint('90')).toBeNull();
    expect(readTrim('H11')).toBe('Black leather');
    expect(readTrim('CAAA')).toBe('Beige cloth');
    expect(readTrim('RAB')).toBe('Black with green check cloth');
  });
});
