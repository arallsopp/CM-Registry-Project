import { readCommission } from '../domain/commission';
import { readPaint, readTrim } from '../domain/paint';
import { carStatus, verdictOn } from './decisions';
import type { Car } from './types';

const STATUS = { waiting: 'Waiting for a registrar', accepted: 'Accepted by a registrar', rejected: 'Rejected by a registrar' };
const CLAIM = { pending: 'waiting for a registrar to confirm', confirmed: 'confirmed', rejected: 'claim rejected' };
const ROAD = { taxed: 'Taxed', sorn: 'SORN' };
/** Some email apps ignore links much longer than 2,000 characters. */
const MAX_LINK = 1900;

/** An email about a car, with nobody to send it to yet. Only registrars' copies should name the owner. */
export function carEmail(car: Car, withOwner = false): string {
  const d = readCommission(car.commission).best;
  const year = d?.facts.find((f) => f.label === 'Model year')?.value;
  const title = [year, d?.model ?? 'Triumph TR', car.commission].filter(Boolean).join(' ');
  const verdict = verdictOn(car);
  const line = (label: string, value: string | undefined) => (value ? `${label}: ${value}` : '');
  const code = (value: string, name: string | undefined) => (name ? `${name} (${value})` : value);
  const owner = withOwner && car.claim
    ? `${[car.claim.name, car.claim.memberNo && `member ${car.claim.memberNo}`].filter(Boolean).join(', ')} (${CLAIM[car.claim.status]})` : '';

  const body = [
    title, '',
    ...[
      line('Status', STATUS[carStatus(car)]), line('Registrar’s note', verdict?.note), line('Owner', owner),
      line('Numberplate', car.registration), line('Engine number', car.engine), line('Chassis number', car.chassis),
      line('Colour now', car.colour), line('Original colour', code(car.paintCode, readPaint(car.paintCode)?.name)),
      line('Original trim', code(car.trimCode, readTrim(car.trimCode) ?? undefined)), line('SORN status', car.road && ROAD[car.road.status]), line('Notes', car.notes),
    ].filter(Boolean),
  ].join('\r\n');

  const link = (text: string) => `mailto:?subject=${encodeURIComponent(`TR register: ${title}`.replace(/\p{Cs}/gu, ''))}&body=${encodeURIComponent(text)}`;
  // Whole characters, so a shortened email can't end in half an emoji, which can't be encoded.
  const chars = [...body.replace(/\p{Cs}/gu, '')];
  if (link(chars.join('')).length <= MAX_LINK) return link(chars.join(''));
  while (chars.length && link(`${chars.join('')}…`).length > MAX_LINK) chars.pop();
  return link(`${chars.join('')}…`);
}
