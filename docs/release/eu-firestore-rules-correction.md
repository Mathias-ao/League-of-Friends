# EU staging · Firestore rules correction for #396

Rules-only correction stacked on the accepted #396 candidate (`f0cf565a`). No Functions, website, worker or configuration change: the accepted #396 application revision stays as reviewed.

## Finding

- The application uses the `(default)` Firestore database of `age-of-friends-staging-eu` (Admin SDK `getFirestore()`, web `getFirestore(app)`).
- The earlier "deny-all" preflight read the rules of a separate evidence database in the same project, not `(default)`.
- The rules released on `(default)` are byte-identical to `firestore.rules` on main `a12096ac` (sha256 `21ec778136873e9168b91e2f34de04b1202bea0f96114b9067f142a7bbf54c07`). Their final catch-all lets any active application administrator read every collection except `authLinks`, `events`, `battleReckonings` and `chronicleInscriptions` from a client. That would include private Council seals, named speech, Event audiences and disclosure records (`privateCouncil/*`), Chronicle invitation slots, binding judgments and rare-moment reviews (`matches/{id}/…`), other players' private state (`players/{id}/private/*`, `players/{id}/chronicleRareControls/*`) and approval records.
- #396's own rules exclude only `privateCouncil`; Chronicle invitations, judgments and private player state remain readable by administrators.
- Storage rules on the project are deny-all and match the repository.

## Correction

The final catch-all becomes `allow read, write: if false`. Unchanged:

- a member's own `players/{id}` documents and subcollections, except the Chronicle offer ledger `chronicleRareControls`, which is now callable-only even for its owner;
- live draft reads by draft participants (`matches/{m}/civilizationDrafts/{g}`, the only direct client read the website performs);
- the pre-existing administrator Event reads (`events/{id}` and non-Warmup subcollections);
- every explicit server-only path.

All other access stays callable-mediated. Server code uses the Admin SDK and is not subject to these rules. Application administrator role ≠ infrastructure access: project IAM principals (console, Admin SDK, `gcloud`) are unaffected by Firestore rules and remain governed by IAM.

## Deployment artifact

- File: `firestore.rules` at this PR's exact head. sha256 `9bf8ebfb8005d50ec15321b459ae2d543ff633085485d35f2ea1ad25b47a18b8` (LF line endings).
- Target: project `age-of-friends-staging-eu`, database `(default)`, rules only. The repository's `.firebaserc` default alias is **not** the EU project, so the project must always be passed explicitly:

  `firebase deploy --only firestore:rules --project age-of-friends-staging-eu`

- Verify after release: read back the `cloud.firestore` release on the project and compare the active ruleset source digest with the sha256 above. Confirm the separate evidence database release is unchanged.
- Order: release these rules **before** any #396 Functions or website deployment that writes Council or Chronicle data.

## Rollback

- **Never restore the previous ruleset.** It is identical to main `a12096ac`, and it exposes existing Chronicle invitation slots, judgments and reviewed moments to administrator reads even when Council is disabled or empty.
- The only rollback target is [`firestore-rollback-deny-all.rules`](firestore-rollback-deny-all.rules), which denies all direct client access (sha256 `41a4b33a783fd2fb595b3a2ea1e9cd85743b5c7d80a2b905bb8494c539f59c13`). Release it with the same explicit project and database, then read back its digest.
- Effect of the rollback target: the participant draft subscription stops receiving live updates, so other devices see picks after a refresh. Draft actions and every other feature go through callables and keep working. No stored data is touched.

## Regression evidence

- `functions/tests/firestore-privacy-rules-emulator.cjs`: client SDK against the emulator, 7 personas (unauthenticated, signed-in unlinked, author, recipient, unrelated, inactive, administrator). It covers every private Council, Chronicle and player path for get, set and delete, plus collection lists and collection-group queries. The Chronicle offer ledger is denied to its owner and to an administrator reading their own ledger (567 checks).
- Negative controls: the deployed `(default)` rules fail (administrator reads a Council seal); #396's rules fail (administrator reads a Chronicle invitation slot).
- `council-rules-emulator.cjs` and `first-inscription-emulator.mjs` now assert that administrators cannot read another player's documents. `player-warmup-rules-emulator.mjs` still passes, with the administrator Event reads preserved.
