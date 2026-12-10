/** Who can see what. A real service would have to enforce this on its server. Nothing here saves anything. */
import { carStatus } from './decisions';
import { search } from './register';
import type { Car } from './types';

export type Viewer = { role: 'visitor' } | { role: 'member'; name: string; memberNo: string } | { role: 'registrar' };

/** `known` is only that the register knows of the car, with its model and year. */
export type Access = 'full' | 'published' | 'known';

const tidy = (memberNo: string) => memberNo.toLowerCase().replace(/[^a-z0-9]/g, '');
const sameMember = (a: string, b: string) => !!tidy(a) && tidy(a) === tidy(b);

/** Whether the claim on a car is this member's, whatever became of it. */
export const isClaimant = (car: Car, viewer: Viewer): boolean =>
  viewer.role === 'member' && !!car.claim && sameMember(car.claim.memberNo, viewer.memberNo);

export function accessTo(car: Car, viewer: Viewer): Access {
  if (viewer.role === 'registrar') return 'full';
  if (viewer.role === 'visitor') return 'known';
  if (isClaimant(car, viewer)) {
    if (car.claim!.status === 'confirmed') return 'full';
    // Claiming a car someone else added mustn't reveal it. Older records don't say who added them.
    if (car.claim!.status === 'pending' && (car.addedBy === undefined || sameMember(car.addedBy, viewer.memberNo))) return 'full';
  }
  return car.publish && car.claim?.status === 'confirmed' && carStatus(car) === 'accepted' ? 'published' : 'known';
}

/** Cars someone can see in full or that have been published, for listing. */
export const visibleCars = (cars: Car[], viewer: Viewer) => cars.filter((c) => accessTo(c, viewer) !== 'known');

/** A car that's only known has to be asked for by a whole number, so its numbers can't be guessed a bit at a time. */
export function findCars(cars: Car[], query: string, viewer: Viewer): Car[] {
  const exact = new Set(search(cars, query, true));
  return search(cars, query).filter((c) => accessTo(c, viewer) !== 'known' || exact.has(c));
}
