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
| `src/store/` | Storage, search and register files |
| `src/ui/` | Screens (Preact) |

## Storage

Records and photos are in the browser's IndexedDB, so **each device has its own register**. Register files move
records between devices: a member can send one car to a registrar, who decides and sends a file back. There is no
sign-in, so claims, decisions and the registrar pages are not protected: anyone could edit a file to say a claim
was confirmed. That needs a server.

When a file is loaded, the newer copy of each car supplies its details. Claims and registrars' decisions have their
own dates and are merged separately, in `src/store/decisions.ts`.

The screens only use the `RegisterStore` interface in `src/store/types.ts`. To go online, write another
implementation and change the one line in `src/ui/context.ts`. Sign-in and access rules have to be enforced
by that backend. GitHub Pages can still host the app.

Never commit real register files here: this repository is public and they contain members' contact details.

## Known gaps in the decoding data

- The numeric paint table (TR4 to TR6) and trim table are incomplete. Unlisted paint codes show their colour family.
- Sources disagree on where the TR6 CF series changes model year, and on the last TR3A.
- Colour swatches show the colour family, not the exact shade.

Sources: [Triumph Wedge Owners Association](https://triumphwedgeowners.org/vin-numbers-decoded/),
[Rimmer Bros](https://rimmerbros.com/c/Triumph-TR6-Vehicle-Information), [Moss Motors](https://mossmotors.com/tr6-vin),
[Vintage Triumph Register](https://vintagetriumphregister.org/), [Classic Car Hub](https://classiccarhub.co.uk/triumph-paint-colour-codes/).
