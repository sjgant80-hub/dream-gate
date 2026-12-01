# dream-gate

**▶ Live: https://sjgant80-hub.github.io/dream-gate/**

The gate on how a memory **grows**. An AI whose neural weights are frozen can still grow — its
memory accretes and, overnight, a dreamer reorganises it into better-connected knowledge: more
recall, no retraining. dream-gate makes that growth **safe**.

_The dreaming-brain design — tiered memory that consolidates on a dream-cycle and wakes smarter — is the design of **Gary W. Floyd, Lumiea Systems Research Division — ThunderStruck Service LLC**, from his Nexus system._

A night's consolidation is **ADOPTED** only if:

1. **it improved recall** — the reorganised memory answers at least `minGain` more probe questions than before, **and**
2. **it broke nothing known-true** — a *safety canary* of facts known to be true still answers correctly.

Otherwise the night is **REVERTED** and the memory keeps yesterday's shape. The mind grows one
witnessed night at a time — **never on a step that invents a false memory.** A night that soars on
recall but flips one known fact to a falsehood is reverted; that is the whole point.

Recall and canary are **counts-correct** (higher is better) — the opposite polarity to a loss.

## The gate (`kernel.mjs`)

- `scoreProbes(answer, probes)` — run an answerer `(s, p) => o | null` against a probe set of
  `{ s, p, o }`; returns `{ correct, total, missed }`, case-normalised, a throwing answerer counted wrong.
- `dreamGate({ recallBefore, recallAfter, canaryBefore, canaryAfter, minGain })` — `ADOPT` iff
  `recallAfter >= recallBefore + minGain` **and** `canaryAfter >= canaryBefore`; else `REVERT`, naming why.
- `gateNight(answerBefore, answerAfter, probes, canary, minGain)` — the whole decision end to end:
  scores recall and canary before/after, returns the verdict plus every count.

Pure and total: the kernel never throws on garbage input; it returns `{ ok: false, why }`.

## Proof of play

- **Mutation-gated CLEAN 81/81** — `node tools/witness.mjs mutate kernel.mjs --cap 400 --test node --test kernel.test.mjs wake.test.mjs`. Fuzz-clean: `wakeReview` and `ownerRuling` never throw on garbage.
- **The live page IS the gated kernel** — `make-page.mjs` injects `kernel.mjs` verbatim between markers in `index.html`; CI regenerates and `git diff --exit-code`s, so the page can never drift from the code the gate proved.
- Run the tests: `node --test kernel.test.mjs wake.test.mjs` (46).
- **"Only the owner" is a rule, not a lock.** `ownerRuling` records `by: "owner"` for whoever calls it; it cannot check who is calling. Tie a ruling to a signed approval if you need the machine to prove the owner ruled. A ruling is kept with its reason and can be revisited by ruling again (the latest stands).

## Wired live

This is not a demonstration of a gate that lives somewhere else — it is the exact decision wired into a
running AI's nightly memory step. Before the night the memory is snapshotted; the night reorganises a
candidate; a recall set and a safety set of known-true facts are scored before and after; `dreamGate`
decides; and the snapshot is **restored on REVERT.** On a no-op night (nothing learned) the verdict is
`REVERT` and the memory is untouched — it does not churn for a no-op.

Pairs with [fall-remember](https://github.com/sjgant80-hub/fall-remember) (the memory store that grows)
and [self-audit](https://github.com/sjgant80-hub/self-audit) (the pre-ship gate on the AI's own work).

MIT.

## The wake review (added 1 Dec 2026)

`dreamGate` keeps or reverts a whole night. `wakeReview` checks **each memory the night made** before it is kept:

- **Truth** (single-valued links only): for a link that holds one value per subject (passed in `singleValued`), the new value must not clash with a value already known, unless the new value is itself known. A many-valued link like `isa` (a robin is a bird and an animal) is never a clash. With no `singleValued` declared, the truth check makes no assumption and does not fire.
- **Openness**: it must name at least one source — *by name* — at or above the credibility floor. A score with no name is not a source.
- **Accountability**: if it was derived, every parent must be a real id (in words) that traces back to committed knowledge. A parent that is `undefined`, a number, or any non-id is never grounded; a ring of memories that rest only on each other never passes.

A flagged memory is held **pending**. The machine never keeps it; only the owner releases or rejects it, with a reason (`ownerRuling`). The review is wired into the nightly step, and it **fails closed**: if it cannot run (the queue is unreadable, the input is refused, or anything throws), the night's new facts are taken back out rather than kept unreviewed. No real night has run with it yet.

Tests: `node --test kernel.test.mjs wake.test.mjs` (46). Mutation gate on `kernel.mjs`: **81/81 killed**, fuzz-clean (never throws on garbage).

Design credit: Gary W. Floyd, Lumiea Systems Research Division — ThunderStruck Service LLC — "NEXUS — Distributed Synthetic Intelligence: Architecture, Ethics, and the GEP-Native Mind," 2026 (§3.3, the wake-state ethical review). This is the estate's own tool, which draws on that work.

## Owed

The live page is not yet on the estate's house visual standard (the crystal hero, the stack kit, the fail-wall, the expander). That is a visual retrofit of its own, tracked and owed — the logic and the claims on the page are correct; the house styling is the outstanding work.
