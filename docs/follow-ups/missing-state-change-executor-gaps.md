# Follow-up: `missing_state_change` executor-signal gaps (B2)

**Status:** open, deliberately deferred (2026-06-02)
**Severity:** false-positive source, low volume
**Related:** the v0.54 new-window/download fix (`openedNewWindowOrDownload`) closes
the third FP in this cluster; the two below are left open on purpose.

## Context

The honest full-surface spoonworks re-validation (run `trucp69ve6r6j9vk0i4ttkfc`)
produced 3 `missing_state_change` clusters, all false positives. Adversarial
triage confirmed all three controls are genuinely wired and functional:

1. **"Download label"** (`/admin/orders/[id]`) — `onClick` → `window.open(url, '_blank')`.
   Opens a new tab; the current page legitimately shows no change.
   **→ FIXED** in v0.54 via the `openedNewWindowOrDownload` signal.
2. **"Create return label"** (`/admin/orders/[id]`) — `onClick` → `setLoading(true)`
   (button text → "Creating…", `disabled` set) → `await fetch(POST ...)`.
3. **"Increase quantity"** (`/products/[slug]`) — `useState` increment, async React
   re-render of the quantity display.

## Root cause for #2 and #3

Two real gaps in how `execute.ts` assembles `PostState` for the UI click path:

- **`networkRequests` is hardcoded `[]`.** `execute.ts` builds the click `PostState`
  with `networkRequests: []` (and calls `classifyNetworkRequests([], ...)`). So
  `classifyMissingStateChange`'s `networkCompleted = postState.networkRequests.length > 0`
  is **always false** on this path — a button that does nothing but fire a POST
  (no URL change, no DOM topology change) is indistinguishable from a dead button.
  This is why "Create return label" (a real POST) is flagged.

- **`domMutationCount` counts only `childList` mutations.** Per the v0.53 design,
  "meaningful" mutations are `addedNodes + removedNodes > 0`. A loading-state flip
  (`disabled` attribute + text "Creating…") is an `attributes`/`characterData`
  mutation, not `childList`, so it is not counted. Same for a text-only quantity
  re-render that swaps a text node's content without adding/removing nodes.

## Why deferred rather than fixed now

Both fixes touch the **core detector's true-positive surface**, and this detector's
entire job is to catch genuinely-dead controls:

- Threading real `networkRequests` into the click `PostState` requires capturing
  per-action network activity in the UI executor (it is captured elsewhere but not
  wired here). Worth doing, but it is an executor change, not a classifier change,
  and needs its own test fixtures.
- Counting `attributes`/`characterData` mutations as "state change" would suppress
  these FPs but also risks suppressing real TPs (a `disabled` flip with no user-
  visible effect is arguably still "nothing happened"). Needs calibration.

Given (a) this is a low-volume FP category (2 clusters), (b) the target app has been
swept repeatedly so real bugs here are already depleted, and (c) the project's
history of timing/observer tweaks regressing TPs, the disciplined call is to record
the root cause and defer rather than risk a core-detector regression for 2 FPs.

## Suggested approach when picked up

1. Wire real per-action `networkRequests` into the UI click `PostState` (the
   highest-value, lowest-ambiguity fix — a POST is an unambiguous state change).
2. Only then consider an `attributes`-mutation signal, gated so a pure `disabled`
   flip with no other change does **not** count (preserve the dead-button TP).
3. Add fixtures mirroring "Create return label" (POST+loading) and a text-only
   stepper before changing the classifier.
