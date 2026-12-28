# ADR-0002: Independent `release-please` package trains for KB Chat

## Status

Accepted — 2026-12-28 (locked before KB Chat Wave 1; not yet shipped).

## Context

`kbui` (`0.17.0`, verified in `package.json` and `release-please-config.json` on 2026-12-28) currently releases `@kb.ui/tokens`, `@kb.ui/css`, and `@kb.ui/react` in lockstep from a single root package `"."` (`include-component-in-tag: false`). Adding `packages/chat-core` and `packages/chat` without excluding them from root `"."` would force base `kbui` releases on every chat commit and couple early `0.1.x` chat iteration to the base library's `0.17.x` cadence. Existing host apps also pin different `@kb.ui/react` versions (`0.15.x` vs `0.17.x`). That premise could fail if `release-please` drops `exclude-paths` support or if chat moves to a separate repository.

## Decision

Keep `release-please` as the sole release tool and isolate KB Chat onto independent component-tagged package trains:

1. Add `"exclude-paths": ["packages/chat-core", "packages/chat"]` to root `"."` in `release-please-config.json`.
2. Add independent entries for `packages/chat-core` (`component: "chat-core"`, `include-component-in-tag: true`, tags `chat-core-v*`) and `packages/chat` (`component: "chat"`, `include-component-in-tag: true`, tags `chat-v*`), with matching `0.1.0` entries in `.release-please-manifest.json`.
3. Version wire `schemaVersion` independently from npm semver.

Enforced by `scripts/pack.check.ts`, `scripts/check-consumer.ts` (testing `@kb.ui/chat` against both `0.15.x` and `0.17.x` `@kb.ui/react` peers and verifying zero chat leakage into `@kb.ui/react`-only consumers), and `release-please` dry-run checks. Exempts cross-cutting root tooling changes (`package.json`, CI), which may still touch root `"."`.

## Options considered

- **Independent `release-please` package entries with root `exclude-paths` — Chosen.** Keeps one release tool, prevents chat commits from bumping base `kbui`, and supports separate `0.1.x` chat tags.
- **Lockstep releases with base `kbui` — Rejected.** Forces rapid `0.1.x` chat changes to bump `@kb.ui/tokens`, `@kb.ui/css`, and `@kb.ui/react`, creating churn for non-chat consumers.
- **Add Changesets alongside `release-please` — Rejected.** Splits release automation across two tools, duplicating changelog logic, tagging workflows, and publish gates.
- **Separate repository for KB Chat — Rejected.** Slows token, CSS, and Storybook co-development and duplicates CI, Biome, TypeScript, and consumer checks.

## Consequences

- Maintainers manage three release PR trains (`kbui`, `chat-core`, `chat`) and keep `@kb.ui/chat` compatible across its declared `@kb.ui/react` peer range.
- Consumer checks must install and test against both the lowest supported (`0.15.x`) and current (`0.17.x`) `@kb.ui/react` releases.
- Publish workflows must route `chat-core-v*` and `chat-v*` tags without disturbing base `latest` or `@next` tags.

## Soundness boundary

- `exclude-paths` stops `packages/chat*` commits from triggering base `kbui` releases, but commits that also edit root files or `packages/tokens` will still trigger the root train as intended.
- Consumer checks verify the declared lowest and current peer versions (`0.15.x`, `0.17.x`), not every intermediate patch release.

## Threat model

- Defends against accidental base `kbui` version bumps, chat JS/CSS leaking into `@kb.ui/react`-only installs, and unverified peer-version drift breaking existing host apps.
- Does not defend against npm registry outages or manual out-of-band `npm publish` invocations bypassing GitHub Actions.

## Non-goals

- Replacing `release-please` for base `kbui` packages.
- Bundling `@kb.ui/chat` inside `@kb.ui/react`.
- Supporting `@kb.ui/react` versions older than `0.15.x`.

## Revisit if

- `release-please` `exclude-paths` fails to isolate root vs component PRs in CI dry runs.
- Chat packages grow a separate maintainer group or CI matrix that justifies splitting into a dedicated repository.

## Adoption

- Owner: `kbui` release maintainers (`release-please-config.json`, `.release-please-manifest.json`, `scripts/pack.check.ts`, `scripts/check-consumer.ts`).
- Current state: Not yet configured; planned as Wave 1 (`KBW-018`) and verified in `KBW-026` of Phase 1 (`chat-v0.1.0`).

## Validation

- **Planned confirmation:** `release-please` dry run confirming a chat-only commit opens no root `kbui` release PR; `bun run test:pack` and `bun run test:consumer` verifying zero chat assets in `@kb.ui/react` installs and compatibility with `@kb.ui/react` `0.15.x` and `0.17.x`.
- **Executed evidence:** Baseline `package.json`, `release-please-config.json`, and `.release-please-manifest.json` verified at `0.17.0` on 2026-12-28.

## Links

- Architecture spec: [docs/chat/architecture.md](../chat/architecture.md)
- Companion architecture decision: [ADR-0001](0001-kb-chat-three-layer-architecture.md)
