export function About() {
  return (
    <>
      <h1>About this app</h1>
      <p>This is a prototype, created by a member after a conversation with Chris M. It’s a proof of concept, meant to be thrown away once it has shown what’s possible.</p>

      <section class="block">
        <h2>What it demonstrates</h2>
        <ul class="plain">
          <li><b>Easier self-registration.</b> It helps members find their plate and type its number correctly.</li>
          <li><b>Cleaner data.</b> It fixes common slips, such as a zero typed for the letter O, or an L for a 1.</li>
          <li><b>Sanity checks.</b> It decodes each number, and questions any that don’t suit the car or that Triumph never issued.</li>
          <li><b>Privacy.</b> Non-members only learn whether a car is known. Members see other cars’ details only if the owner agrees.</li>
          <li><b>Registrars’ tools.</b> They can review cars, find any car or owner, and import a list they already keep. Those pages would be behind sign-in.</li>
        </ul>
      </section>

      <section class="block">
        <h2>No guarantees</h2>
        <p>The decoding comes from public sources and members’ knowledge, and some of it will be wrong. Please don’t rely on it to buy, sell or authenticate a car. Ask a registrar.</p>
        <p>It works as if members and registrars share one register. For now, that register is only in this browser, so nobody elsewhere sees what you add, and it could be lost at any time.</p>
      </section>

      <section class="block">
        <h2>How it’s made</h2>
        <p>It’s a progressive web app, so you can add it to your home screen and use it offline. It’s written in TypeScript with Preact and hosted on GitHub Pages. There’s no server or shared database.</p>
      </section>
    </>
  );
}
