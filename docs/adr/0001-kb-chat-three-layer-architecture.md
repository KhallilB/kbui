# ADR-0001: Three-layer framework-agnostic architecture for KB Chat

## Status

Accepted — 2026-12-28 (locked before KB Chat Wave 1; not yet shipped).

## Context

KB Chat needs to work inside React apps while staying reusable in non-React apps (Svelte, Vue, Solid, or Custom Elements) without rewriting freshness, drift, return-summary, or concurrency rules. HCI evidence (Buçinca et al., CSCW 2021; Parnin & Rugaber, 2011) shows those verification and re-entry invariants are the core safety value of the workspace, not decorative UI. Putting them inside React hooks or coupling styles to `@kb.ui/react` internals would force every non-React host to fork safety logic. That premise could fail if no non-React host or pure-core consumer ever adopts KB Chat, leaving two packages to maintain for one framework.

## Decision

Split KB Chat into three strictly separated layers:

1. **`@kb.ui/chat-core` (`packages/chat-core`, pure TypeScript, 0 runtime deps):** Owns serializable types, pure functions (`assessEvidence`, `compareReviews`, `summarizeReturn`, `buildContextPlan`), framework-free `subscribe`/`getSnapshot` controllers, and an optional deterministic event reducer.
2. **Shared styles & DOM contract (`@kb.ui/chat-core/styles.css`, re-exported at `@kb.ui/chat/styles.css`):** Plain CSS using only `@kb.ui/tokens` custom properties and semantic `data-*` state attributes, with zero React and zero global resets.
3. **`@kb.ui/chat` (`packages/chat`, React + `@kb.ui/react` peer):** Thin controlled React components, render slots, ARIA wiring, and DOM lifecycle hooks (`ResizeObserver`, portals, focus restoration).

Enforced by package dependency checks, `scripts/pack.check.ts`, and a zero-React plain-TypeScript document-reviewer canary in CI. Exempts browser-only DOM mechanics, which stay in the framework adapter.

## Options considered

- **Three-layer split (`chat-core` + `data-*` CSS + React adapter) — Chosen.** Keeps safety invariants testable without React/DOM, shares one CSS contract across frameworks, and enables pure-core adoption (Entry Point #4).
- **Single React-only `@kb.ui/chat` package — Rejected.** Ties freshness, concurrency, and styling to React hooks, forcing non-React adopters to fork safety logic.
- **Web Components only (`@kb.ui/chat-wc`) — Rejected.** Complicates React render-slot ergonomics (`Chat.ReviewCard` wrapping host components), SSR, and `@kb.ui/react` peer composition while still needing a headless core.

## Consequences

- Every new state or visual mode must be modeled first as a core type and `data-*` attribute before wiring React props.
- Two npm packages (`@kb.ui/chat-core` and `@kb.ui/chat`) must maintain synchronized exports and semver compatibility.
- React components cannot shortcut domain math locally; all freshness, drift, and return logic routes through `@kb.ui/chat-core`.

## Soundness boundary

- Static import checks and the headless canary catch React, DOM, and host-product imports in `chat-core`, not semantic bugs in host callbacks or host mutation handlers.
- CSS `data-*` contracts enforce visual parity only when a non-React adapter emits the documented attributes and imports `@kb.ui/tokens`.

## Threat model

- Defends against accidental coupling of safety invariants (stale-revision blocking, `null !== null` equality, approval-vs-applied separation) to React lifecycle quirks or host-specific code.
- Does not defend against malicious host callbacks, untrusted server payloads bypassing host authorization, or host CSS specificity overrides.

## Non-goals

- Shipping Svelte, Vue, Solid, or Custom Element adapters in Phases 1–4.
- Embedding provider transport SDKs, network clients, or persistence inside `@kb.ui/chat-core`.
- Mirroring host stores into a second authoritative store.

## Revisit if

- Maintaining the `chat-core` / `chat` boundary doubles feature cost with zero non-React or pure-core (`Entry Point #4`) consumers after Phase 4.
- `@kb.ui/tokens` drops CSS custom property stability across minor releases.

## Adoption

- Owner: `kbui` maintainers (`packages/chat-core`, `packages/chat`).
- Current state: Not yet adopted in code; planned for Phase 1 (`chat-v0.1.0`).

## Validation

- **Planned confirmation:** `scripts/pack.check.ts` verifying zero runtime deps and zero React imports in `@kb.ui/chat-core`; `scripts/check-consumer.ts` running `@kb.ui/chat-core` without React; CI headless document-reviewer canary; CSS `data-*` contract tests across light, dark, and `forced-colors: active`.
- **Executed evidence:** None yet (packages not created).

## Links

- Architecture spec: [docs/chat/architecture.md](../chat/architecture.md)
- Companion release decision: [ADR-0002](0002-kb-chat-independent-release-trains.md)
