import { dorettiGuess } from '../domain/commission';

/** A Doretti's number is only digits, so it could be anything. Ask rather than assume. */
export function DorettiNote({ typed, onPick }: { typed: string; onPick: (number: string) => void }) {
  const guess = dorettiGuess(typed);
  return guess ? <p class="note">Is it a Swallow Doretti? <button type="button" class="link" onClick={() => onPick(guess)}>Yes, it’s a Doretti</button></p> : null;
}
