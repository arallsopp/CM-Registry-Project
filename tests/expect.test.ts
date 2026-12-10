import { describe, expect, it } from 'vitest';
import { about, checkFit, expected, MODELS, questions, samples, type Choices } from '../src/domain/expect';
import { readCommission } from '../src/domain/commission';

const one = (model: string, c: Choices) => {
  const p = expected(model, c).patterns;
  expect(p).toHaveLength(1);
  return p[0];
};

describe('what a number should look like', () => {
  it('narrows a TR4A as more is known', () => {
    expect(expected('TR4A', {}).patterns.map((p) => p.parts[0].text).sort()).toEqual(['CT', 'CTC']);
    expect(one('TR4A', { axle: 'Independent' }).parts[1].meaning).toBe('5 digits, from 50001 to 78687');
    expect(one('TR4A', { axle: 'Independent', year: '1966' }).parts[1].meaning).toBe('5 digits, from 64148 to 75171');
    const c = { axle: 'Independent', year: '1966', steering: 'Left-hand drive', overdrive: 'Fitted at the factory' };
    expect(one('TR4A', c).plate).toBe('CTC ••••• LO');
  });
  it('spells out a VIN', () => {
    const p = expected('TR8', { year: '1980', market: 'California', body: 'Convertible', gearbox: '5-speed manual' }).patterns;
    expect(p.map((x) => x.plate)).toContain('TPZDV8A•••••••');
  });
  it('only offers answers that go together', () => {
    const steering = (c: Choices) => questions('TR6', c).find((q) => q.facet === 'steering')?.options;
    expect(steering({ fuel: 'Carburettors' })).toEqual(['Left-hand drive']);
    expect(steering({ fuel: 'Petrol injection' })).toHaveLength(2);
  });
  it('has something to say about every model', () => {
    for (const m of MODELS) {
      expect(expected(m, {}).patterns.length, m).toBeGreaterThan(0);
      expect(about(m).places.length, m).toBeGreaterThan(0);
      expect(about(m).notThis.length, m).toBeGreaterThan(0);
    }
  });
  it('never offers an answer that leaves nothing', () => {
    for (const m of MODELS) for (const q of questions(m, {})) for (const a of q.options) {
      for (const q2 of questions(m, { [q.facet]: a })) for (const b of q2.options) {
        expect(expected(m, { [q.facet]: a, [q2.facet]: b }).patterns.length, `${m} ${a} ${b}`).toBeGreaterThan(0);
      }
    }
  });
});

describe('checking a number against a description', () => {
  it('agrees with the decoder on every number it describes', () => {
    const bad = samples().filter(({ model, number, choices }) =>
      readCommission(number).best?.model !== model || checkFit(model, choices, number).verdict !== 'fits');
    expect(samples().length).toBeGreaterThan(200);
    expect(bad).toEqual([]);
  });
  it('explains what differs', () => {
    expect(checkFit('TR4A', { axle: 'Solid axle' }, 'CTC60000').messages[0]).toMatch(/you chose solid axle, but this number means independent/);
    expect(checkFit('TR4A', { year: '1967' }, 'CTC60000').messages[0]).toMatch(/1967.*1965/);
    expect(checkFit('TR5', { overdrive: 'Fitted at the factory' }, 'CP2727').messages.join()).toMatch(/added later/);
    expect(checkFit('TR6', {}, 'CP2727 O').messages[0]).toMatch(/TR5 number/);
    expect(checkFit('TR6', {}, 'CF1234').messages[0]).toMatch(/expect U or UO/);
    expect(checkFit('TR8', { market: 'Canada' }, 'TPZDV8AT204667').messages[0]).toMatch(/California/);
  });
  it('copes with letters in any order, and typing slips', () => {
    expect(checkFit('TR7', { gearbox: '5-speed manual', market: 'Canada' }, 'ACW12345 UCF').verdict).toBe('fits');
    expect(checkFit('TR7', { gearbox: '4-speed manual' }, 'ACG12345 F').verdict).toBe('differs');
    expect(checkFit('TR5', { overdrive: 'Fitted at the factory' }, 'CP2727 0').verdict).toBe('fits');
    expect(checkFit('TR4A', {}, 'ICTC60000').verdict).toBe('fits');
  });
  it('checks Italias and Dorettis', () => {
    expect(checkFit('Doretti', {}, '1208').verdict).toBe('fits');
    expect(checkFit('Doretti', {}, '1292').verdict).toBe('unknown');
    expect(checkFit('Italia', { steering: 'Left-hand drive' }, 'TS69050 LCO').verdict).toBe('fits');
    expect(checkFit('Italia', {}, 'TS69050 L').messages[0]).toBe('TS69050 L is a TR3A number, not an Italia. An Italia’s number ends in CO or COO.');
    expect(expected('Italia', { steering: 'Left-hand drive', overdrive: 'Fitted at the factory' }).patterns.map((p) => p.plate)).toEqual(['TSF ••• LCOO', 'TS ••••• LCOO']);
  });
  it('does not judge what it cannot read', () => {
    expect(checkFit('TR5', {}, 'CP2727E').messages[0]).toMatch(/engine number/);
    expect(checkFit('TR8', {}, 'TPAZDV8204667').verdict).toBe('unknown');
    // Reads as a VIN, but with a factory letter that doesn't suit its serial.
    expect(checkFit('TR8', {}, 'TPZDV8AA204667').verdict).toBe('unknown');
    expect(checkFit('TR5', {}, 'CP9999').verdict).toBe('unknown');
  });
});
