# TR Car Register

A PWA for decoding, finding and recording Triumph TR cars (TR2 to TR8).
Live at <https://arallsopp.github.io/CM-Registry-Project/>. A member project, not an official TR Register service.

## Run it

```sh
npm install
npm run dev     # then open the address it prints
npm test
npm run build
```

Pushing to `main` tests, builds and deploys to GitHub Pages.

## How it's arranged

| Path | What it does |
| --- | --- |
| `src/domain/series.ts` | Commission-number ranges and their sources. **Registrars' corrections go here.** |
| `src/domain/commission.ts` | Reads commission numbers and VINs, and fixes lookalikes (O/0, L/I/1, S/5, B/8, Z/2, G/6) |
| `src/domain/paint.ts` | Paint and trim codes |
| `src/domain/registration.ts` | UK numberplate formats. Suggests corrections, never applies them |
| `src/store/` | Storage, search, registrars' decisions and emails |
| `src/ui/` | Screens (Preact) |

## Storage

The prototype behaves as if members and registrars share one database. That database is really the browser's IndexedDB,
so nobody elsewhere sees it. There is no sign-in: people say whether they're a non-member, member or
registrar, separately in each browser tab. `src/store/access.ts` decides what each can see, but only for show, so owners'
details and the registrar pages are not protected.

Every car waits for a registrar to accept or reject it, on the registrars' pages. Registrars can also import cars from a
CSV file: those with no problems are accepted straight away, and the rest wait for review. Changing a car's number, or
correcting a rejected car, sends it back to the queue.

The screens only use the `RegisterStore` interface in `src/store/types.ts`. To go online, write another
implementation and change the one line in `src/ui/context.ts`. Sign-in and access rules have to be enforced
by that backend. GitHub Pages can still host the app.

Never commit real lists of cars here: this repository is public and they contain members' details.

## Known gaps in the decoding data

- The numeric paint table (TR4 to TR6) and trim table are incomplete. Unlisted paint codes show their colour family.
- Sources disagree on where the TR6 CF series changes model year, and on the last TR3A.
- Colour swatches show the colour family, not the exact shade.

Sources: [Triumph Wedge Owners Association](https://triumphwedgeowners.org/vin-numbers-decoded/),
[Rimmer Bros](https://rimmerbros.com/c/Triumph-TR6-Vehicle-Information), [Moss Motors](https://mossmotors.com/tr6-vin),
[Vintage Triumph Register](https://vintagetriumphregister.org/), [Classic Car Hub](https://classiccarhub.co.uk/triumph-paint-colour-codes/).
