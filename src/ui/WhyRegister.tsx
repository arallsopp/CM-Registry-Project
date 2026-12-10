export function WhyRegister({ heading: H = 'h2' }: { heading?: 'h1' | 'h2' }) {
  return (
    <>
      <H>Why register my car?</H>
      <ul class="plain">
        <li><b>It gets a second opinion.</b> A registrar who knows the model checks its number.</li>
        <li><b>It gets a record.</b> Its details and photos are kept together, with the date they were added.</li>
        <li><b>Mistakes come to light.</b> Numbers get copied wrongly over the years. Better to find out before you need the paperwork.</li>
        <li><b>It helps every TR.</b> Each car adds to what the club knows about which ones survive.</li>
      </ul>
      <p class="then">You stay in control. Other members only see your car’s details if you agree, and they never see your name.</p>
    </>
  );
}

export function JoinNote() {
  return (
    <aside class="note join">
      <h3>Is it yours? Join to register it</h3>
      <p>Registering cars is for members of the TR Register. You could also get help from people who know TRs, technical manuals, local groups and member discounts.</p>
      <div class="actions">
        <a class="button" href="https://www.tr-register.co.uk/membership/join" target="_blank" rel="noopener">Join the TR Register</a>
        <a href="https://www.tr-register.co.uk/membership/Why-Join-us" target="_blank" rel="noopener">See what members get</a>
        <a href="#/why">Why register my car?</a>
      </div>
    </aside>
  );
}
