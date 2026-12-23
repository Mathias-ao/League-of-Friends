# Age of Friends

**Age of Friends** (AoF) is a private, persistent Age of Empires II: Definitive Edition league for friends. Players upload their real recordings, and those Games become Season standings, Gold, Power Rating, statistics, earned identity, Reputation, Relationships, a personal Chronicle, recognition and the Living War Room.

The repository keeps its original name, **League of Friends**.

## Where things stand

The major V1 features are built and running on EU staging. The remaining work is consolidation, the owner's genuine hosted E2E, artistic polish, then launch and maintenance. See [STATUS](docs/STATUS.md).

## Documents

| Read | For |
|---|---|
| [AGENTS.md](AGENTS.md) | How agents work here: product invariants, roles, risk classes, merging, staging runbook |
| [docs/STATUS.md](docs/STATUS.md) | What is live, what is pending, next step, owner decisions |
| [Design Library](docs/product/README.md) | Approved product design: specifications 00–15 and creative companions |
| [System Map](docs/product/SYSTEM-MAP.md) | Where each feature lives in the code and tests |
| [docs/OPERATIONS.md](docs/OPERATIONS.md) | Environments, project setup, releases, rollback |
| [docs/DEVELOPMENT-HISTORY.md](docs/DEVELOPMENT-HISTORY.md) | How V1 came to be |

## Repository layout

```text
functions/          Firebase Functions backend (Node 22, TypeScript); config/ holds economy balance
web/                Player website (React, Vite); Firebase Hosting serves web/dist
replay-tools/       Python recording worker (private Cloud Run) and extraction/statistics models
contracts/          Shared social-evidence contract and runtime schema
firestore.rules     Firestore security rules (storage.rules denies all client access)
.aof-recordings/    Genuine recordings and TownBell analyses used by tests
replay-lab/         Local statistics review tool (development only)
scripts/            Corpus, ingestion, emulator and release helper scripts
branding/ seasons/ events/   Player-facing brand, Season and Event content
docs/               Status, operations, history, Design Library, contracts and source methods
```

## Develop and test

Genuine recordings and TownBell controls live in the private [aof-recordings](https://github.com/Mathias-ao/aof-recordings) repository. From the project root, use your own read access to match the CI pin in `.github/actions/recordings/action.yml`.

```bash
git clone --filter=blob:none --no-checkout git@github.com:Mathias-ao/aof-recordings.git .aof-recordings
git -C .aof-recordings sparse-checkout set current-188329 current-188329-lowelo
git -C .aof-recordings checkout --detach 34ecdbf8f4f0b8106400f2bec8809db7bfd244b4
python -m pip install -r replay-tools/requirements.txt
python replay-tools/tests/verify_current_recordings.py
```

For an existing checkout elsewhere, set `AOF_RECORDINGS_DIR` to its absolute root. Missing originals fail the tests. Fork PRs cannot access the Actions deploy key, so recording-dependent checks need a trusted branch in this repository. Never add originals or keys to this repository. Older public commits retain their original contents.

The primary regression runs each recording in `current-188329/` twice and verifies complete native packages. Focused checks also use standard starts in `current-188329-lowelo/`.

Use Node.js 22 and Python 3.12. No production project is committed; local work uses the Emulator Suite with a `demo-` project ID.

```bash
npm ci --prefix functions && npm run build --prefix functions && npm test --prefix functions
```

```bash
npm ci --prefix web && npm run build --prefix web && npm test --prefix web
```

```bash
python -m pip install -r replay-tools/requirements.txt && python -m unittest discover -s replay-tools/tests
```

```bash
npx firebase-tools@14.27.0 emulators:start --project demo-league-of-friends
```

- **Emulator suites:** files such as `functions/tests/*-emulator.mjs` are not unit tests. Run them the way their job in `.github/workflows/emulators.yml` does, with the pinned genuine recordings it uses.
- **Single tests:** the [System Map](docs/product/SYSTEM-MAP.md#test-entry-points) explains how to run one test on its own.
- **Website without Firebase configuration:** the site runs as a clearly labelled, memory-only preview. See [web/README.md](web/README.md).
- **Never commit** service-account keys, `.env` files, private player data or any other secret.
