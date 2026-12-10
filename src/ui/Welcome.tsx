import { useState } from 'preact/hooks';
import type { Viewer } from '../store/access';
import { AboutYou, readAboutYou } from './AboutYou';
import { WhyRegister } from './WhyRegister';

/** Asks who someone is, in place of signing in. */
export function Welcome({ current, onChoose }: { current: Viewer | null; onChoose: (v: Viewer) => void }) {
  const [asMember, setAsMember] = useState(false);
  const [error, setError] = useState('');
  return (
    <>
      <h1>Welcome to the TR car register</h1>
      <p>Find out what your Triumph TR’s numbers mean, and put it on the register. It’s for the TR2 to TR8, Doretti and Italia.</p>
      <p class="note">This is a prototype, so there’s no password. In the finished version, members and registrars would sign in.</p>

      <section class="block">
        <h2>Who are you?</h2>
        <ul class="roles">
          <li>
            <div><h3>I’m not a member</h3><p>Decode a number, and see whether a car is on the register.</p></div>
            <button class="button" onClick={() => onChoose({ role: 'visitor' })}>Look around</button>
          </li>
          <li>
            <div><h3>I’m a member</h3><p>Add your cars, keep them up to date, and choose whether to show them to other members.</p></div>
            {!asMember && <button class="button" onClick={() => setAsMember(true)}>Continue as a member</button>}
            {asMember && (
              <form class="form" noValidate onSubmit={(e) => {
                e.preventDefault();
                const r = readAboutYou(e.currentTarget as HTMLFormElement);
                if (r.problem !== undefined) setError(r.problem);
                else onChoose({ role: 'member', name: r.owner.name, memberNo: r.owner.memberNo });
              }}>
                <AboutYou name={current?.role === 'member' ? current.name : ''} memberNo={current?.role === 'member' ? current.memberNo : ''} />
                {error && <p class="error" role="alert">{error}</p>}
                <div class="actions"><button class="button">Continue</button><button type="button" class="link" onClick={() => { setAsMember(false); setError(''); }}>Cancel</button></div>
              </form>
            )}
          </li>
          <li>
            <div><h3>I’m a registrar</h3><p>Review cars, find any car or owner, and import lists.</p></div>
            <button class="button" onClick={() => onChoose({ role: 'registrar' })}>Continue as a registrar</button>
          </li>
        </ul>
      </section>

      <section class="block"><WhyRegister /></section>
    </>
  );
}
