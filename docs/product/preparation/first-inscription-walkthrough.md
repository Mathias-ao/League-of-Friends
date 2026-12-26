# First Inscription: local walkthrough (owner and Design Curator)

**What this is.** An isolated, memory-only preview of the Retainer's First Inscription ceremony (design 11 section 3; creative direction 11a section 2.2). It uses the real deterministic composition engine and the established stone-and-parchment entry slab. It is a presentation and journey preview on synthetic data: not a hosted build, not staging, not owner E2E acceptance, and not a claim about genuine gameplay. Nothing persists beyond the browser visit.

**Run it** (from `web/`, after `npm ci`):

```
npm run preview:first-inscription
```

Open <http://127.0.0.1:5193/>. The config forces the design-preview repository and the ceremony flag; no Firebase project is reached and every other build leaves the ceremony off.

**Journey to walk**
1. Sign in with Steam (preview), present the sample Favor `K7M4Q9`, choose any alias. The ceremony opens before the Season gate; the league beneath is inert.
2. *Welcome frontispiece.* Check the tone: ceremonial admission, not a questionnaire; an uncertain answer is stated to be honest; a note that history is untouched appears for members who have history.
3. *Ten decisions* (V3, owner, 26 December 2026). One at a time, readable manuscript prompts, keyboard/radio accessible; each answer is saved as it is chosen. Every prompt has four choices and an uncertain answer. The last two prompts only colour the passage. The illustrated look of 11a section 2.2 follows separately.
4. *Resume.* Choose two answers, press "Leave for now", sign in again: the welcome offers "Resume the inscription" and lands on the first unanswered prompt.
5. *Review.* Answers listed in the Retainer's own words with "Change"; nothing mechanical is shown.
6. *Seal.* The opening passage appears with the closing line. It is the First Leaf of 90 to 140 words and begins "Before the Emperor’s seal, <name>…". No scores, traits, ratings or rewards appear anywhere.
7. *Transition.* "Open your Chronicle" (offered once the Retainer can browse the league) opens the book at the Personal Leaf, which shows the First Inscription above Honours. Otherwise "Continue to the League" returns to the Season gate; Season entry works afterwards.
8. *Sign-out* is available on every step. Reloading the page resets the memory-only preview.

**Known preview quirks** (not product behaviour): the preview owner profile is the sample "D'Karius", so the Personal Leaf heading shows that name while the passage uses the alias typed at sign-in; the preview Favor flow precedes the ceremony.

**What the walkthrough does not show.** Hosted behaviour; deployment or activation; measured Personality and the declared-versus-measured contrast (authorized revelation only); illustrated or illuminated artwork beyond the existing seal and parchment; the existing-member path against real data (covered by emulator tests).

**Backend proof.** `functions/tests/first-inscription-emulator.mjs` (Firestore emulator workflow `first-inscription-emulator.yml`) covers concurrent saves, idempotent completion, direct SDK/REST denial including administrators with a positive control, cross-player isolation, existing-member preservation and Season-entry enforcement. Server and client gates are both off by default (`AOF_FIRST_INSCRIPTION_V1`, `VITE_AOF_FIRST_INSCRIPTION`).

**Please record** on the PR: what reads as ceremonial versus form-filling, any wording to polish (wording is polishable within 11 section 3.2 without changing meanings), and any missing experiential element. Material deviations from the approved direction go to the owner through the existing milestone process.

**Owner outcome (10 December 2026).** Approved, subject to two minor visual refinements (league-identity note styling; more distinct answer labels). Design Curator assessment not yet recorded.

**Before any runtime activation:** cause of the one transient Functions-suite failure burst; paired flag enablement only in an isolated environment. Both flags stay off everywhere else. Confirmed on 10 December 2026: sign-out satisfies the account-controls clause (design 11 section 3.1) and the book-lock scope is intended.
