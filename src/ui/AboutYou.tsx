export interface Owner { name: string; memberNo: string; contact: string }

/** Who a member is. Use inside a form, and read it with `readAboutYou`. */
export function AboutYou({ name, memberNo }: { name: string; memberNo: string }) {
  return (
    <div class="pair">
      <div class="field"><label for="ownerName">Your name</label><input id="ownerName" name="ownerName" defaultValue={name} autocomplete="name" required /></div>
      <div class="field"><label for="memberNo">Register membership number</label><input id="memberNo" name="memberNo" defaultValue={memberNo} autocomplete="off" spellcheck={false} required /></div>
    </div>
  );
}

/** What was typed, or a message about what's missing, having moved to that box. */
export function readAboutYou(form: HTMLFormElement): { owner: Owner; problem?: undefined } | { problem: string } {
  const f = new FormData(form);
  const get = (k: string) => String(f.get(k) ?? '').trim();
  const missing = [['ownerName', 'Enter your name.'], ['memberNo', 'Enter your register membership number.']].find(([k]) => !get(k));
  if (missing) { form.querySelector<HTMLElement>(`#${missing[0]}`)?.focus(); return { problem: missing[1] }; }
  return { owner: { name: get('ownerName'), memberNo: get('memberNo'), contact: '' } };
}
