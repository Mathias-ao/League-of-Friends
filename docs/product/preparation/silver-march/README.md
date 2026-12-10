# Silver March Retainer preview (isolated, local, fictional)

Documentation and a local witness only. **Not** an executed E2E case, **not** owner experience acceptance, **not** a deployed browser experience. No friends, hosted service, deployment, runtime activation, IAM or production-reachable route is involved.

## Launch (reproducible, local)

```
npm ci --prefix web
npm run preview:silver-march --prefix web
```

Open `http://127.0.0.1:5191/tests/silver-march-preview.html?retainer=E&state=pre`. `retainer` is `A`-`H`, `state` is `pre` (before the Grand Opening) or `post` (after an authorized, fictional revelation). The buttons at the top switch both. Open **Chronicle** on the profile for the earned identity, the identity collection and, after revelation, the Personality sliders.

Regenerate the data (needs `npm run build --prefix functions`): `node functions/tests/support/write-silver-march-data.mjs`. A test fails if the committed `web/tests/silver-march/data.generated.json` differs from the accepted evaluator's output.

## Walking through the Chronicle

Open **Chronicle** on the profile. The three books to compare: **Hugh** (`retainer=H`, new: Personal Leaf with the First Inscription, every other leaf unwritten), **Baldwin** (`B`, developing: three Battles against Cedric, ending in a first answer to a run of losses) and **Aldric** (`A`, mature: a long contest with Duncan, fellowship with Edmund, and one grave turn with Geoffrey). The books are the same before and after the Grand Opening. Their Battles are hand-authored; the accounts are written by the accepted writer with no social history. Opening passages, honour dates and records are presentation-only. Reflective invitations are not demonstrated here.

## What is real, synthetic and presentation-only

| Section | Provenance |
|---|---|
| Rivalry, Bond, Chivalry rows | **Accepted evaluator** (`projectSocialEventProgression` + `projectLivingHistoryView`) over the disclosed synthetic INT-C2A/C2B post-binding history, ids relabelled to the fictional Retainers. Proves history semantics and presentation, **not** genuine source admission. |
| Identities, collection, Personality sliders, accomplishments, the labelled mature extension | **Presentation-only** hand-authored fixtures. No evaluator produced them. |
| Genuine recording evidence | **None** in this preview. No genuine participant is relabelled a Retainer; genuine admission stays in the hash-pinned Python suite and the INT-C2B emulator job. |

Every evaluated history is at most eight Games (the temporary reader limit is not circumvented). Aldric's 30-Battle career is shown as the eight evaluated Games plus two rows explicitly labelled presentation-only.

## Isolation and the veil

- Mounted from `web/tests/` only: outside `tsconfig` (`include: src`), outside `index.html`, never in `npm run build` (verified: the built `dist` contains no preview text). A test also fails if anything under `src/` imports preview or test code.
- Separate `vite.silver-march.config.ts` pins `demo-silver-march` with emulator flags, so the existing Living History surface renders. It names no hosted project.
- Fixture repository replaces the data source behind the **unchanged** profile components. No Firebase client, no network, no storage, no administrative bypass.
- **Before the Grand Opening Personality, Reputation and Relationships are absent from the payload**, not merely hidden (`visibleTo(...,'pre')`; test enumerates the exact keys and forbids every track, stage and direction token). Incoming and outgoing Relationships are both withheld.
- After revelation, internal banks, career units, thresholds and reciprocity never enter the preview payload (the generator projects stage and honest state only).

## The eight fictional Retainers

| | Retainer | Career | Evaluator history (Games) | What it shows |
|---|---|---|---|---|
| A | Emperor Aldric | C4 Mature, 30 | helper, 8 | Mature: Paladin identity, full collection, Bond/Rivalry outgoing to Duncan, Chivalry, labelled presentation-only Gallantry and Rivalry extension |
| B | Baldwin | C1 First Campaigns, 3 | helper, 3 | New-ish: one accomplishment, early outgoing Bond/Rivalry, mostly Developing Personality |
| C | Cedric | C2 Emerging, 8 | beneficiary, 2 + unknown source scope | **Pending** Relationships (never zero); partly measured Personality |
| D | Duncan | C3 Established, 16 | beneficiary, 8 | Established: **incoming** Bond/Rivalry from Aldric only; Cavalier identity |
| E | Edmund | C3 Established, 16 | helper, 6 | Established ally: outgoing Bond/Rivalry to Frederic, Chivalry; Monk identity |
| F | Frederic | C2 Emerging, 8 | beneficiary, 6 | Beneficiary: incoming only, never Edmund's Chivalry |
| G | Geoffrey | C2 Emerging, 8 | helper, 4 + worker unavailable | **Unavailable** (not lost, not zero) |
| H | Hugh | C0 New Empire, 0 | none | New: neutral Retainer identity only, no history, Developing everything |

## Screenshots (local witness, 5 views)

`01-edmund-before-opening.jpg` (real profile, neutral/earned title, concealed Personality, existing placeholder insignia) · `02-aldric-identity-collection.jpg` (Chronicle leaf: earned identity and collection) · `03-duncan-chronicle-after-opening.jpg` (Personality sliders) · `04-duncan-relationships-after-opening.jpg` (preview panel: directional Relationships, Cruelty Not yet measured) · `05-geoffrey-unavailable.jpg` (honest Unavailable).

## Material gaps and interpretations (not silently compromised)

1. **No identity portrait artwork exists.** Identities are names only; the selected title shows as text. The neutral/earned portrait experience is therefore not demonstrable.
2. **No approved Reputation or directional Relationship player component.** The existing profile still shows its legacy Reputation insignia (Gallantry/Cruelty/Chivalry) and a legacy "Source-qualified Personality pending" panel in **both** states; they do not consume this data. The preview adds one clearly tagged preview-only panel using the design 09/10 stage names. It is a stand-in, not a design.
3. The existing Living History component is plain (unstyled list/meters); Personality score text is low contrast on the parchment. Not redesigned here.
4. A reciprocal two-direction Relationship cannot be produced from the single-direction synthetic fixture, so Duncan shows incoming only. Reverse progression is not fabricated.
5. Cruelty and Hostility are Not yet measured (Hostility, being secret, is not displayed at all).
6. Event and recording deeds in the same Battle fail closed (temporary safeguard); the eight-Game reader limit and the `AOF_BATTLE_OCCURRENCE_V1` chronology dependency remain.
7. Personality, identities and the mature extension are fixtures: they do not prove genuine derivation.

## Relevant acceptance case IDs (`e2e/case-register.json`, all remain NOT_RUN)

PER-02, PER-07, PER-08, PER-10 (Pending/unavailable/no leakage); IDN-01..07 (identity entitlement and selection, fixtures only here); REP-01..10 and REL-01..18 (semantics only through the accepted evaluator tests, not this witness); HIS-09.
