/** The owner's agreement to show their car to other members. */
export const Publish = ({ checked, onChange }: { checked: boolean; onChange: (yes: boolean) => void }) => (
  <div>
    <label class="tick flush"><input type="checkbox" checked={checked} aria-describedby="publish-hint" onChange={(e) => onChange(e.currentTarget.checked)} />Show this car to other members</label>
    <p class="hint" id="publish-hint">Once a registrar accepts it, members will see its numbers, details and photos. They won’t see your name, notes or SORN status. Otherwise they’re only told it’s a known car.</p>
  </div>
);
