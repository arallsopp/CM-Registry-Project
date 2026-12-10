export const NotAllowed = ({ who }: { who: string }) => (
  <>
    <h1>This page is for {who}</h1>
    <p><a href="#/welcome">Change who you are</a>, or <a href="#/">find a car</a>.</p>
  </>
);
