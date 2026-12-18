# Age of Friends — player website

React 19 + TypeScript + Vite client. Firebase Hosting serves `web/dist` with an SPA fallback. Features and where they live: [System Map](../docs/product/SYSTEM-MAP.md).

## Run

Use Node.js 22.

```bash
npm ci --prefix web
```

```bash
npm run dev --prefix web
```

```bash
npm run build --prefix web && npm test --prefix web
```

```bash
node scripts/test-player-site-boundaries.mjs
```

The last command checks the callable boundaries and needs `functions/` to be built first. To run one test, run this from `web/`: `node --import ./tests/register-assets.mjs --import tsx --test tests/<file>.test.ts`.

**Isolated previews** use fictional data only and never touch Firebase:

```bash
npm run preview:silver-march --prefix web
```

```bash
npm run preview:first-inscription --prefix web
```

The design-review launcher uses `vite.design-review.config.ts`; see the [design review guide](../docs/product/preparation/design-review.md).

## Modes

- **Preview:** without Firebase web configuration the site runs a clearly labelled, memory-only preview with illustrative names and Battles. Reloading resets it.
- **Live:** copy `.env.example` (or `.env.staging.example` for EU staging) to `.env.local` and supply the Firebase web app configuration. Partial configuration fails visibly. Never put a service-account credential in a Vite variable. Check a staging build with `scripts/verify-staging-web-env.mjs`.
- **Emulators:** `VITE_USE_EMULATORS=true` enables the local email/password administrator bootstrap. Never ship emulator configuration.

## Sign-in

Players sign in with Steam OpenID. The backend (`beginSteamSignIn`, `steamAuthCallback`) verifies the assertion and mints a Firebase custom token with UID `steam:<steamId64>`. A new player then redeems an Emperor's Favor, which links the Steam identity to a permanent AoF `playerId`. No Steam Web API key is needed. Add any custom website origin to `STEAM_AUTH_ALLOWED_ORIGINS` in the Functions environment.

## Data access

- **No direct writes:** views never write Firestore. All reads and writes go through callables behind `src/data/FirebaseLeagueRepository.ts`. `PreviewLeagueRepository` implements the same interface.
- **Direct reads:** the only direct Firestore reads are a member's own `players/{id}` subtree, except the Chronicle offer ledger, the live civilization-draft subscription for draft participants, and an administrator's read of Event documents (not Warmup correspondence). Administrators have **no** direct read of other players' private data. See `firestore.rules`.
- **Private data:** owner-private, veiled or unrevealed data is never shown without its authorized read. Missing evidence is shown as Pending, never as zero.
