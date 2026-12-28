# kbui home

A maintained product home for kbui: identity, one playful working composition, links to recipes, the workspace demo, components, and getting started. The home, playground, recipes, and component catalog share one visual frame. Detailed API docs remain in Storybook; the same demo sources power both the site and Storybook tests.

## Run and build

From the repository root:

```bash
bun install --frozen-lockfile
bun run build
bun run --filter @kb.ui/storybook build:site
bun run --filter @kb.ui/storybook preview:site
```

Serve the combined `apps/storybook/dist/` directory as one site. The home lives at `/`, the playground at `/playground/`, recipes at `/recipes/` (`/examples/` redirects there), the component catalog at `/components/`, legacy catalog redirect at `/components/qa/`, the settings/operations workspace at `/compare/`, installation at `/setup/`, theme guidance at `/setup/themes/`, release notes at `/changelog/`, and Storybook at `/storybook/`. The site routes are separate built HTML entries, so direct loads need no application fallback. Relative asset and documentation paths support hosting under a subdirectory. Deploying only the landing bundle breaks documentation links.

Embed `/playground/?embed=compact` for an interactive button and a picker covering every catalog component. Search by name, category or description, then use Example to switch between the same examples shown in the catalog. Link to `/playground/#playground` for the full controls and code.

After building the site, run `bun run --filter @kb.ui/storybook verify:previews -g "compact picker"` to check every component in the small embed.

For fast home edits, use `bun run --filter @kb.ui/storybook dev:site`. Live catalog previews and documentation links require the combined static preview; the Vite development server does not serve Storybook.

## Maintain the examples

| Source | Role | Storybook proof |
| --- | --- | --- |
| `SiteFrame.tsx` | Shared brand, navigation, current-page state, skip link and footer | `stories/Home.stories.tsx`, `stories/Workbench.stories.tsx`, `stories/Recipes.stories.tsx` |
| `Home.tsx` | Product home, links, and the latest-release pill | `stories/Home.stories.tsx` |
| `Changelog.tsx`, `changelog-model.ts`, `release-notes.ts` | `releaseCopy` supplies public notes for every generated changelog version, including future and maintenance-only releases; edited summaries remain optional overrides. Breaking instructions survive absent upgrade copy. Version links open the selected release. Follow [release guidance](../../../CONTRIBUTING.md#releases) | `stories/Changelog.stories.tsx`, `stories/changelog-model.test.ts`, `stories/release-notes.test.ts` |
| `PlanDemo.tsx` | Day-off composition, rendered directly by the home | `stories/PlanDemo.stories.tsx` |
| `Workbench.tsx` | Prop playground, copied JSX, and six searchable component entries | `stories/Workbench.stories.tsx` |
| `Catalog.tsx` | Searchable catalog, shareable component pages, canonical API summaries and live Storybook previews | `stories/Catalog.stories.tsx`, `stories/catalog-source.test.ts` |
| `CatalogComparison.tsx` | Optional pinned dark preview alongside the light example | `stories/CatalogDetails.stories.tsx`, `e2e/runtime.spec.ts` |
| `CatalogSkinControls.tsx`, `catalog-skin.ts`, `CodeEditor.tsx`, `component-style-preview.ts`, `style-compiler.ts` | Component styling workbench: highlighted CSS editing, real Tailwind utilities, copied usage and isolated live preview | `stories/CatalogSkinControls.stories.tsx`, `stories/catalog-skin.test.ts`, `stories/style-compiler.test.ts` |
| `CodePanel.tsx` | Read-only CodeBlock presentation, build-time highlighting, disclosure and clipboard recovery | CodePanel, Setup, Workbench and Recipes stories |
| `catalog/site-samples.ts` | Generated playground combinations | Source coverage and `verify:code` |

Edit the shared source rather than saving a new study or duplicating a demo for the home. Callers supply separate `siteRoot` and `storybookRoot` values: shared navigation stays on site pages, while API links resolve to Storybook. Static inner pages use `../` and `../storybook/`; Storybook page stories use `../` and `./`. Full API tables and accessibility guidance stay with the existing component documentation.

The day-off composition owns ephemeral plan-name, activity-selection and note state. It composes the exported `Card`, `Button`, `Checkbox`, `Dialog`, `Input`, `Progress` and `Status`. Shared `Checkbox` labels, descriptions, keyboard behavior and forced-color rendering replace site-owned checkbox markup. `Checkbox` values derive progress and the summary. The note uses `Input`, survives activity changes and renaming, and clears on reset alongside selections and the plan name. Clear note empties the field and returns input focus; Done, Enter and Escape move focus to the plan summary without discarding text. Checklist rows keep padding around both controls and descriptions. Renaming uses the actual `Dialog` and `Input`, including empty-name feedback, Escape dismissal and focus restoration. No state is saved or sent anywhere. The visual bloom changes when every activity is selected, including activities added through the existing dialog. Component behavior remains owned by kbui.

The workbench preserves the real `Button` preview, reset to the page theme, variants, sizes, disabled state, semantic themes, motion reduction, code generation and clipboard failure feedback. It lives on its own site page without placing its controls on the landing page. The live preview uses the shared site palette and native component materials. It follows the page theme until the visitor selects a local override; Reset clears that override.

## Design and geometry

The chosen direction is a bold living poster, explicitly selected by the owner. Chalk and graphite surfaces, a persimmon accent and restrained illustration colors frame expressive type and one small interaction. The home introduces kbui by letting visitors use a composed interface; a linked component index explains the functional parts, while prop controls stay in the playground.

Considered alternatives were an illustrated little world and a quieter editorial home. The living poster gives the identity more expression while keeping ordinary links, checkboxes, and a dialog familiar. Motion is limited to interaction feedback and respects reduced-motion preferences.

`logo.svg` owns the mark: a 36-unit square canvas, uniform 6-unit strokes, and exact 45-degree arms. The favicon uses the same path. The bloom uses eight equal circles around a common center, with a central disk and simple face. The checkbox tick comes from the shared `Checkbox` SVG, independent of font glyphs. All geometry is flat SVG or actual rounded shapes; layered paper shadows add depth without scaling or tilting interactive controls. The curated color composition uses the same exact flat geometry without construction-guide overlays.

`site.css` owns the common typography, page chrome and spacing. `home.css` and `plan-demo.css` carry the tactile landing direction. `surface-polish.css` extends it to Components, Playground and Get Started with theme-aware paper surfaces, calmer copy, hover/press feedback, selection transitions and reduced-motion support.

This site continuation starts from the exact `v0.7.0` tag. Manifest versions remain 0.7.0 until the release pipeline bumps them. React props and interaction implementations retain that baseline; default package colors, `Card` materials and segmented-control CSS now include the palette refresh. `Select`, `Checkbox`, `RadioGroup`, `Switch`, `Input` adornments and overlay behavior come from the released components. Unreleased `Heading`, `Text` and `Link` additions remain in the original checkout and are not represented as 0.7.0 exports.

`workbench.css` owns page-specific layout. All compositions inherit the navigation theme and native component materials.

Spacing has three local foundations: `--page-gutter` for shared page edges, `--section-space` for vertical pacing, and `--card-inset` for composition padding. The headline scales with its own column. Checklist rows use a fixed control column and a flexible text column, symmetric padding, and explicit title/description leading. The final call-to-action stays inset even at intermediate desktop widths; the home stories guard against losing those margins. On phones, the header wraps when space is tight, checklist rows retain their full label hit area, and navigation, secondary links, and demo actions have at least 44-pixel tap areas. Mobile section insets stay at 24 pixels with 32/48-pixel vertical spacing.

`accessibility.css` owns shared system-color support across home, recipes, and workbench. The [maintained feature map](../../../docs/features.md) links capabilities to canonical docs and checks; the `kbui-docs-features` skill maintains that map.


## Catalog source contract

The catalog covers all 70 public components, including `Kbd` and `Stepper`. The [paper theme](../themes/PaperTheme.stories.tsx) is a public Storybook example under **Themes → Paper**, separate from package components and recipes. It runs the [restyling guide](../../../docs/guides/restyling.md#paper-theme) example.

`catalog/source.ts` uses Storybook's own CSF parser to derive example names and IDs from colocated component stories. It reads API tables and usage blocks from `packages/react/docs/components/<Name>.md`; `catalog/definitions.ts` holds grouping, short descriptions and curated example exports and labels. The source test compares the catalog against public exports and rejects malformed API rows or missing guide entries.

A build-time virtual module supplies that data to the site and Storybook without bundling the Node parser into the browser. Guide and component-story changes invalidate the module during development. `build:site` ends with `verify:catalog`, which checks every story and documentation ID against the built Storybook index. An ID mismatch fails the build.

`/components/` opens a full-page searchable component directory with category filters, descriptions and example counts. Selecting a card opens component details with a live example, canonical state choices, code and API guidance. `?component=input&state=components-input--with-error` addresses an example directly. Selection pushes a shareable URL; All components restores directory filters, scroll and focus. Unknown components offer recovery and unknown states fall back with a notice. Navigation owns the site theme; redundant Light/Dark example choices stay hidden and legacy links map to the canonical example.

`catalog/definitions.ts` curates the small example picker for every component. Each list includes the default and a few useful variants or compositions; labels can explain their purpose. The source loader rejects missing exports or a missing default. Components with one example omit the picker. Full CSF stories and their tests remain intact, including advanced examples reached through existing links. Those links show an additional-example note instead of adding test cases to the picker. `RadioGroup`’s Primary/Neutral control stays attached to the Segmented example rather than adding color variants as separate choices.

Each inspector retains up to six titled Storybook preview documents in an in-memory least-recently-used cache. Returning to a cached example preserves its native node, draft and interaction state. The previous canvas stays visible while a requested document loads. Readiness checks the requested canonical source and generation, so late content cannot replace the current example. Cloudflare’s `/storybook/iframe.html` to `/storybook/iframe` redirect is accepted with the same origin and exact query values; query ordering is normalized. The release verifier reproduces the HTTP redirect against the built artifact. Reload replaces only the selected document. Hidden and loading frames stay inert and cannot pull focus or scroll the parent. Insertion order remains stable because moving iframe DOM nodes reloads browsing contexts.

Theme updates reach the same-origin Storybook root before paint and through an exact-parent message without document navigation. Body portals inherit that root theme. QA embeds skip automatic story playback. Loading completes when story content mounts; after ten seconds the status offers reload and a direct Storybook link, while late content may still recover.

Root observation fits iframe height to content, including wrapping and font loading, and disconnects on document changes. Small controls center in compact canvases; fields/cards use readable widths, while layout primitives keep full width. Overlay examples retain room for popups. Expand preview adds space without remounting; content and overlay reserves always win. Explicit expansion during loading overrides deferred compaction. Busy status overlays the canvas without shifting the code toolbar.

Selected state, cached drafts and open code survive theme changes and Back/Forward within the current page session. Refresh retains URL selection but starts new transient documents. API columns remain labelled keyboard-scrollable regions. Canonical component stories own live behavior and accessibility checks; catalog stories and native verifiers cover shell navigation, readiness, cache limits and recovery.

The shared Storybook decorator makes specimen alignment the default in the live catalog, detail previews and standalone component stories. Small controls and their variant groups center in both axes. `Menu` reserves the popup footprint below its trigger, centering the complete trigger-and-popup composition; its native keyboard behavior and focus guards remain unchanged. `Input`, `Card`, `Callout` and `Progress` use centered, readable-width examples with natural internal text alignment. `Grid`, `Panel` and `ScrollArea` retain full-width, top/start alignment. Page compositions keep their own layouts. `component-preview.css` owns presentation; iframe sizing observes the intrinsic `.component-preview-content` height so centered viewport space does not prevent expansion, collapse or content-driven shrinkage. `Inline` documentation examples use a compact minimum stage rather than a full viewport.

### Component styling

The component detail page puts its preview and “Make it yours” inside one shared frame sized to fit within the viewport height below the sticky navigation header, with a toolbar Focus workspace toggle that scrolls the workspace into view and highlights its frame. The preview uses a calm canvas with a component/state caption; Component/CSS/Tailwind tabs lead into the editable content. Compact controls show shared KBUI tooltips on hover and keyboard focus; Escape dismisses hints. The source editor grows through available pane height, with its notification taking space only after editing or an explicit copy/reset action. Copy and Reset use compact icon actions in a transparent editor row; all three modes omit duplicate labels and filename captions. CSS and Tailwind start with commented examples; uncomment a block to try it. Tailwind comments remain highlighted and formatted in the draft while preview classes, generated CSS and copied usage include active utilities only. Styling stays inside this editor; Copy styling includes component usage and theme overrides without a separate read-only output block. Preview Expand, Reload and Storybook icons share its header, replacing the Live preview label and bottom action row. The editor has a recessed code surface and soft outer shadow. Its bottom notification card uses state-specific color and icons for pending, updated, copied and failed outcomes; atomic polite announcements preserve focus. The repeated source helper and code-bottom separator are omitted. Pending motion respects reduced motion, and forced colors retain system contrast. Preview sizing follows the component’s existing width and minimum-height metadata. Wide layouts (`>= 520px`) keep the preview on the left and editing on the right in both single-preview and light/dark comparison modes, including compact components such as `Badge`. In comparison mode, Light preview and Dark comparison render inside framed, elevated theme cards with header bars inside the preview pane while keeping the resize divider and right-hand editor in view; Expand preview and Compact preview resize both frames together. The canvas fills the available preview width and viewport height, centering small controls while retaining their intended size. The split remains at 520–760px with a narrower initial preview and more editor width. Its divider supports mouse/touch dragging, arrow keys (Shift for larger steps), Home/End limits, and Enter/double-click reset. Minimum pane sizes protect both sides. Resizing preserves iframe identity, native drafts, and CSS edits; capture continues across the iframe and releases on pointer cancel or window blur. Below 520px, a capped preview stays above the editor. Preset and fine-tuning controls are omitted; CSS and Tailwind edit the selected component’s visible part directly. CSS and Tailwind tabs preserve independent drafts. The CSS editor uses the `.brand` class; copied usage selects `className` or the correct `classNames` part for that component. Tailwind v4 utilities compile locally with the pinned official compiler and default theme, without Preflight or a CDN. Hover, dark-theme variants and arbitrary values are supported. Both compilers load lazily.

Edits apply after a short debounce to existing preview documents, including retained comparison frames and newly opened portals. Form state and iframe identity survive styling changes. Invalid CSS keeps the last valid preview, reports the error and disables copying until corrected. Reset removes managed CSS/classes and token overrides; site chrome remains unaffected. `CodeEditor` keeps a labeled native `textarea` over escaped syntax spans, synchronizes scrolling, preserves Tab navigation, and uses system text colors in forced-color mode.

### Working code

Component details combine Component, CSS and Tailwind modes in one right-hand editor beside the resizable live preview. Component mode edits the selected snippet's text, props, JSX and hook examples. Drafts belong to each story in the current page session. Reset example restores canonical source; Reset styling restores styles independently. Copy code copies the current source, including an unfinished draft. The active editor mode uses a dark neutral surface with light text in dark mode.

`ComponentCodePreview.tsx` receives code only from its same-origin parent document. Request IDs discard stale compilation results and replies; inactive cached frames do not receive edits. Babel loads on the first edit and compiles TSX inside the existing preview document, using its React and KBUI modules. Imports support `react` and `@kb.ui/react`; snippets end in JSX, a function named Example, or a default export. Syntax errors preserve the current render; a render boundary restores the last working component after render errors. Recovery and reset also work in light/dark comparison. Live compilation validates syntax and marks invalid editors while keeping the last working preview. After an edit, leaving the field formats valid TSX/CSS with the pinned browser Prettier formatter; Tailwind class whitespace is normalized without reordering utilities. Formatting skips Copy/Reset actions, cancels stale results after new edits/refocus/reset, and preserves incomplete drafts. Pristine fields are not formatted or notified. These are local, user-authored scratch examples: code executes in the same-origin preview realm, not a security sandbox, and is never saved or shared by the editor.

Playground, landing installation and recipes use `CodePanel.tsx` and `code-panel.css`. Its disclosure and copy actions use the exported `Button`; the landing installation CTA also composes `Button` with a theme-preserving navigation link. Code opens beneath the live example without remounting it. The panel contains necessary public/React imports and concise selected-state usage. There is no Setup mode. Copy matches the visible example. Open state persists while changing examples; stale clipboard feedback resets. Success replaces the Copy label/icon with Copied and a checkmark for two seconds; repeat copies restart that interval. Fixed button width and a visually hidden atomic status announcement prevent layout changes. The timer clears on example changes and unmount. Clipboard failure shows Copy failed in the action, announces manual-copy guidance, and opens/focuses the code region.

`catalog/code.ts` derives catalog snippets and complete modules from canonical CSF. Storybook's args resolver merges defaults and inherited states; spread expansion preserves later props and explicit JSX children. Required helper declarations and hook imports remain with the example. Generated theme effects and wrapper/type scaffolding are omitted from visible usage. Dark examples retain a local theme container; the default playground has no theme wrapper. Complete modules remain internal compile fixtures, not a panel mode. Storybook test/play scaffolding is excluded.

`catalog/site-samples.ts` generates all 96 playground combinations from the shared control model. Source and model changes invalidate generated samples during development.

Highlighting uses escaped React spans and build-time Shiki/Oniguruma token ranges for TSX, HTML, CSS and shell, selected by sample language; the display and clipboard text remain identical, with no browser parser. Automatic soft wrapping and viewport-bounded height keep long examples contained. Changing the displayed snippet resets its scroll to the start while preserving the open disclosure. A `ResizeObserver` measures the preformatted content; its clamped numeric height settles over 200ms, so shorter snippets shrink without a layout jump. Only syntax ink remounts for a brief update fade; the code region, focus target, toolbar and disclosure stay mounted. The toolbar contains a Code disclosure pill with code icon and rotating chevron, plus Copy; no wrapping control. Enter and Space toggle the disclosure without moving focus. Mobile controls share one row with 44px targets; redundant captions disappear. System colors override syntax colors in forced-color mode. Multiple curated panels have distinct accessible region names.

`bun run --filter @kb.ui/storybook verify:code` compiles complete modules **and** their concise snippets against installed component types and Vite CSS declarations. It covers canonical catalog states, all generated playground combinations, and complete React modules from installation, API and specialized usage guides. `build:site` runs this gate before building. Source tests cover inheritance, JSX override precedence, syntax ranges and state mapping. Unsupported source configuration fails generation or compilation rather than producing partial code.

## Verify

```bash
bun run --filter @kb.ui/storybook test:site
bun run check
bun run test:stories
```

The focused suite covers the home, day-off interaction and validation, workbench search/reset/copy/theme behavior, recipes, catalog search/API/state wiring, and cross-page links. It runs at 320, 390, 768, 1024, 1280 and 1440-pixel widths and in forced colors. Each project selects a Storybook viewport global; the home story asserts the measured width because the addon otherwise resets Vitest viewports to its default. The full Storybook suite adds normal and reduced-motion preferences with automated accessibility scans. Human screen-reader and owner visual acceptance remain separate checks.

Browser verifiers use Node 22.18+ with native TypeScript stripping. For the built preview geometry check, keep the combined static preview running, then run `bun run --filter @kb.ui/storybook verify:previews`. It checks every canonical story at 320px and 1280px for page/frame overflow, content clipping, specimen alignment through expand/compact, readable surface widths, filled `Panel` rows and excess canvas height, plus overlay bounds, live panel collapse, import-and-usage code, real clipboard round trips, and unchanged preview geometry when code is open. It also checks playground controls/reset at both widths, including single-row toolbars and exact visible-code clipboard output. `CATALOG_PREVIEW_URL` can select another preview server. Every canonical state also checks expand/compact sizing. Actual state-switch journeys at 320×568 and 320×844 verify expansion reset, long-to-short code sizing and scroll reset with code left open. Shell stories separately verify resize growth/shrinkage, expanded-height behavior and long-code wrapping. The built check also exercises native keyboard scrolling for long examples; synthetic test events cannot prove browser default scrolling.

### Syntax and interaction feedback

Shiki 4.5 tokenizes TSX in the build adapter; the browser receives original strings and compact semantic ranges, including function names. CSS owns the light/dark code palette. Oniguruma initializes once before synchronous generators run; the JavaScript regex engine failed a Bun TSX fixture.

Shared panels use a 160ms opacity reveal and 140ms toolbar color/press feedback. Text remains visible throughout. Explicit state changes compose 140ms selection colors, 180ms `Button` shape/color changes, 200ms measured preview/code sizing, 220ms theme surfaces and a 160ms code-ink fade after 30ms. The playground reserves only the largest 48px `Button` height within its preview, keeping the surrounding canvas stable across size changes. Inputs and copied source update immediately; CSS transitions retarget naturally on rapid changes. Reduced-motion preferences disable both animation and transitions. Native CSS covers current interactions; consider Motion only when shared-layout, gesture or coordinated exit behavior creates a concrete need. Do not build a partial animation framework.

The shared `motion.css` adds action-driven feedback across the home and playground: 140ms control transitions. Checklist state styling comes from the shared `Checkbox`. Rules opt in only under `prefers-reduced-motion: no-preference`. The home adds a one-time 420–500ms poster entrance with short text stagger and an 8px card settle. Only the card translates; the dialog portal’s parent stays stationary so fixed overlays remain viewport-centered. Playground and catalog directory/detail pages reuse the 420ms heading settle and 500ms content fade with an 80ms lead-in. Content panels use opacity only, so dropdowns, fixed overlays and iframe geometry keep their positioning. Existing panels do not replay their entrance on prop, filter or component-state changes. The bloom changes fill over 200ms as selection completes. Shared fragments use 380ms over 6px (the landing choreography below overrides travel and timing): headings lead paragraphs, checklist labels lead details, and rows use short offsets. Landing progress and summary finish its longer sequence. Checklist summary updates replace only inner text, using 160ms ink feedback without replaying parent entrances or replacing controls/live regions. Live catalog and workspace preview containers reuse the same opacity entrance without moving overlay ancestors. Link arrow glyphs use atomic inline boxes so link underlines decorate the label alone. All entrance/state motion is disabled under reduced motion. The landing page now observes each section and its demo separately: entrances pause offscreen and run once on first intersection. Keyboard focus releases its section immediately; switching to reduced motion releases all pending groups. Observer and preference/focus listeners clean up on unmount. Content stays visible while waiting. The playground's Reduce motion control also disables preview, `Button`, code-height and ink-update motion. Page entrances remain independent of these update effects. Focus indicators remain immediate; disabled actions receive no press movement. Normal/reduced browser scenarios exercise each page, independent paragraph/checklist timing, immediate selection feedback and stable parent entrances.

Catalog detail pages keep previews, copyable usage and API summaries focused. Separate Accessibility sections are omitted; detailed component guidance remains linked through Storybook.

### Dropdowns and focus

Playground Variant and Size use `ControlSelect`, a small typed adapter over KBUI `Select`. Selection behavior, focus restoration, portals and optical rules belong to the library. Popup width follows its trigger, flips at viewport edges, and keeps 44px option targets with a selected check. Labels remain human-readable while copied props retain their actual values. Narrow controls stack when two fields no longer fit. Menus are non-modal so control changes do not lock the page or block another control during exit feedback. This is a site control, not a new public kbui component.

`focus.css` provides a low-specificity 2px keyboard ring with a 2px gap, leaving component-specific contrast and inset rules in control. Pointer focus has no extra outline. `Select` tracks the trigger/popup interaction to retain keyboard focus feedback without pointer rings. It respects focus already moved to an outside control; Tab and keyboard activity restore the ring. Search uses one ring around its wrapper; checklist and code regions use compact offsets. Dark operations content keeps a light ring and forced colors use the system highlight. Focus outlines do not animate. Real-browser scenarios cover pointer selection, Tab return, Escape, reset, popup containment and copied values.

## Release browser pass

`bun run --filter @kb.ui/storybook verify:release` runs against the combined static preview. Install its official browser runtimes with `bunx playwright install chromium webkit` from `apps/storybook` when needed. Use Node 22.18+ for this browser verifier. Each journey uses a fresh browser and context: short-screen mobile Chromium, mobile WebKit portrait and WebKit landscape, with touch enabled. Coverage includes each page’s normal/reduced entrance styling and stationary panel containers, shared-state refresh/Back/Forward, unknown-state recovery, delayed content after iframe load, a stalled/503 preview and successful retry, reduced motion, deferred expanded-canvas compaction, pending-load toolbar stability, rapid latest-state selection, stable `Button` sizing, demo dialog positioning, dropdown selection, wrapped code, all site routes and each component’s default live example. The [deployment workflow](../../../.github/workflows/deploy-site.yml) runs this gate against the staged root-mounted artifact before publishing. The release checker runs Playwright under Node; Bun transport stalled across browser journeys in this environment. This is WebKit engine emulation, not a physical `iPhone` or Safari-device certification. The full canonical-state geometry gate remains `verify:previews`.

### Landing choreography

Landing motion treats the home as a poster assembling. Headline lines settle together over 560ms with a 40ms offset, a straight 14px lift and no rotation; description, actions and footnote overlap at 220/300/360ms. The flower unfolds through a bounded 24-degree rotation and scale without changing its geometry. Checklist labels/details use 110ms row offsets, followed by progress and summary at 660/740ms. Landing copy travels 16px; other surfaces retain their existing 6px fragments. Reduced motion disables all of these effects. No control is disabled, removed or delayed for choreography, and selection changes never replay entrances. `Site/Home/Choreography` verifies offscreen waiting, viewport release and single-run identity; mobile release checks also switch motion preference during the visit.

## On-site setup

`/setup/` covers release installation, one stylesheet import, first component and installed-version checks. `/setup/themes/` covers system/light/dark appearance and a small CSS token override. Home and footer entry points stay local. Home's installer carries package manager and optional typed-token choices into a query URL; installation changes replace that URL so refresh retains choices without filling history. Native Back/Forward between pages keeps normal navigation. Unsupported manager/tokens values fall back to npm/core packages.

`setup-model.ts` owns release commands and bounded settings, using the root package version. The published 0.10.2 packages were verified against their original GitHub release tarballs on 2026-10-28. A fresh npm-only React consumer passed frozen installation, the version guard, TypeScript, runtime rendering and bundled-stylesheet checks. All three trusted publisher connections show Valid after GitHub Actions publication. Future release PRs update marked documentation alongside package metadata. Current commands install `@kb.ui` packages from npm, where stable publication starts at 0.10.1. The 0.10.0 rename release uses GitHub tarballs with the new names; earlier releases keep their `@kbui` archive names. Install commands and shell/CSS examples use the shared wrapping/copy panel; React, HTML, CSS and shell snippets are highlighted at build time with their own grammars. System preview subscribes to color preference changes and cleans up its listener. Both routes use the shared page heading entrance and reduced-motion policy.

Canonical usage remains [Using kbui](../../../docs/guides/using-kbui.md); keep its steps and the setup model aligned. `Site/Setup` covers managers, optional tokens, shared state, themes and overflow; `RELEASE_CHECK=setup` adds built mobile refresh/history, actual copy and live OS-theme checks.

## Default design and theme navigation

Primary `Button` fills and segmented selection share the `color.action`/`action-fg` roles; bright `color.accent` remains available for indicators. Code-panel controls use `Button` variants for closed/open states, with local layout and shape adjustments. `validate-site.sh` also runs canonical component stories in both themes and motion preferences. These checks cover their fixtures, not every possible override or interaction state. Shared contributor requirements live in [Theme and state support](../../../docs/guides/adding-a-component.md#theme-and-state-support); customization examples live in [Restyling kbui](../../../docs/guides/restyling.md).

Workspace Settings and Operations switch through the in-app navigation only. There is no separate Screen selector. Native buttons expose the active page with `aria-current`; drafts, queue filters and search survive screen/theme changes.

The current package source owns the monochrome and persimmon default in `packages/tokens/tokens.json`. Both `@kb.ui/react/styles.css` and `@kb.ui/css/styles.css` include it. `palette.css` only maps site layout names to package roles and supplies illustration colors; it no longer overrides component tokens or styles. Current published packages include these defaults; historical releases retain their original styles. Component stylesheets own optical rules, and `workspace-skin.css` owns the fictional workspace’s layout.

The shared navigation contains a KBUI `Switch` with sun/moon icons, a sliding raised thumb and native checked semantics. Space toggles light/dark while retaining focus. A valid `theme` query wins over remembered `kbui.theme` preference; otherwise the site follows system preference. Storage failures leave the switch usable. Navigation and installer links carry dark mode across routes; query URLs remain shareable. Legacy `skin` query values are ignored and removed on the catalog. No skin choice appears in the site or Storybook toolbar.

`SiteFrame` owns the site theme. Standalone routes apply it to the document root so body portals inherit the same tokens; Storybook-hosted site scenarios keep changes inside their wrapper. All compositions inherit the page theme. The `Button` playground follows that theme until a visitor chooses an explicit local preview theme; Reset resumes inheritance.

Tokens rebind their aliases in both explicit theme containers, including nested light inside dark and dark inside light. Root system preference remains supported by the package. Color, border and shadow changes use brief transitions; the navigation thumb slides in 220ms. Reduced motion removes both theme animation and thumb movement. Shared dark material recipes supply brighter raised faces, upper edge light and contact shadows against deeper inset tracks. The navigation thumb uses the same raised recipe as other neutral controls; elevated content uses `material.surface-bg` so it separates from canvas. See the [material tokens](../../../packages/tokens/tokens.json).

### Complete component catalog

Open `/components/`. All 70 public components and their canonical Storybook examples use current package implementations and their shared default palette. Search and category filters live in the full-page directory; component details provide state selection, API summaries, code and optional paired light/dark previews. Theme changes send a same-origin, exact-parent message to each preview; the Storybook root updates without remounting the story. Existing input values and interaction state survive. Reload preview intentionally resets interaction state and retains the selected theme. Readiness compares canonical document URLs, preserving origin/path/query guards while accepting equivalent query order and encoding. Root theme scope covers portaled `Dialog`, `Popover`, `Menu` and `Tooltip`. Catalog previews use `embed=true`, preventing automated story playback from pulling focus or opening overlays on load.

**Typography and theme foundations** shows body copy, headings, supporting text, an identifier and four surface levels. Body text is 15px/1.6; helpers 13px; controls 14px; standard headings 22px/18px, with larger page titles. Inline identifiers remain at least 13px. Local system sans/mono stacks require no font download.

### Working settings and operations

`/compare/` retains its existing URL and now presents one workspace with the shared app theme. Settings and Operations use the same shipped components. `SkinComparison.tsx` owns the screen and session state; `SettingsScreen.tsx` owns validation/save/discard; `OperationsScreen.tsx` owns queue search/filter/retry. Theme changes preserve drafts, filters and job state. Reload resets fictional work; no backend or durable form storage exists.

Required name/email checks focus the first invalid field. Failed saves retain drafts and remain retryable. The real `Dialog` handles inspection and focus recovery; counts/progress derive from six sample jobs. Explore edge cases exposes save failure and queue recovery. Workspace and live-catalog dropdowns reuse the shared KBUI `Select` adapter `ControlSelect` from the playground/setup. Popup portals explicitly inherit the page theme, with recessed triggers, opaque raised surfaces, named listboxes and save-disabled behavior. Workspace preferences use KBUI `Checkbox`; sidebar/actions use `Button`, and queue search composes `Input` `type=search` with an accessible clear `Button`.

### Verification

`bun run --filter @kb.ui/storybook test:themes` exercises the canonical component stories in light/dark and normal/reduced motion, including accessibility scans. `test:site` covers responsive routes and forced colors. `verify:theme` compares computed `Button`, `Card`, field and `Dialog` materials across Components, Playground, Home and Setup, and compares a standalone package stylesheet with the same previews and grid Cards in both themes, then checks real built iframe identity/input retention, workspace draft retention, keyboard focus, thumb motion, cross-route persistence and legacy URL cleanup. Run against the combined static output:

```bash
CATALOG_PREVIEW_URL=http://127.0.0.1:4182 bun run --filter @kb.ui/storybook verify:theme
CATALOG_PREVIEW_URL=http://127.0.0.1:4182 CATALOG_THEME=light bun run --filter @kb.ui/storybook verify:previews
CATALOG_PREVIEW_URL=http://127.0.0.1:4182 CATALOG_THEME=dark bun run --filter @kb.ui/storybook verify:previews
```

`verify:depth` checks resting material roles and native hover/press states across 15 families in both themes; it complements visual review rather than scoring perceived depth.

`verify:previews` checks all catalog examples at 320px/1280px, gallery theme propagation, content fitting, overlay bounds, code/copy and site panels. Automated checks do not replace human screen-reader or owner visual acceptance. These checks establish local behavior; publication and deployment are separate steps. The shared tokens and component CSS own this default.


### Shared controls and edge coverage

Playground/setup preferences, catalog actions and workspace controls reuse `Input`, `Checkbox`, `Switch`, `Button` and `Select`. Theme choices, catalog filters/example states and workspace choices share `RadioGroup appearance="segmented"`. Consumers validate domain values and own transitions. Search is an `Input` + `Button` composition using `startContent` / `endContent`; filtering and result announcements stay application-owned.

Site chrome reuses semantic KBUI typography, accent and focus roles. `--site-radius-surface` owns repeated app frames; copied composition CSS has a 24px fallback so it works independently. Editorial sizes/leading, illustration palettes and nested theme boundaries stay intentional.

`stories/ControlEdges.stories.tsx` and `e2e/controls.spec.ts` cover native required validation, successful `FormData` and caller-owned reset across five composed controls. `Select`'s error/reset policy stays with the form. Long labels, options and helper/error text wrap inside bounded containers. The native matrix includes 640×450 CSS-pixel reflow, equivalent to a 1280×900 viewport at 200% zoom; it does not automate browser chrome zoom. Run against built Storybook:

```bash
CONTROL_EDGES_URL=http://127.0.0.1:4174/storybook bun run --cwd apps/storybook verify:controls
```


### Component directory and details

`/components/` provides a searchable card grid without a nested scrolling menu or initial preview document. A component opens a focused details page with its examples, generated code, API guidance and preview styling. Returning to the directory preserves filters, scroll, keyboard focus and cached drafts. Retained hidden documents become inert and stop being current previews.

Palette and corner controls apply semantic token overrides only inside the same-origin preview documents. CSS overrides remain selectable separately from authoritative generated React examples. Reset restores the shared app palette without reloading or clearing the example. Optional comparison pins the same canonical example in light and dark; panes stack on narrow screens and retain their interaction state during navigation-theme changes. Preview documents use bounded caches.

Legacy `view=live`, `view=directory` and `view=overview` URLs normalize to the public directory/details route without adding history entries. `/components/qa/` replaces its URL with the parent catalog while preserving component/state/theme, other query parameters, hosted prefixes and hash.

## Writing site copy

Write as if helping a developer use the library: explain when a component is useful, show an example, then cover the details they need to get it right. Use “your app” instead of “the consumer” or “the caller” in public guidance. Keep API names exact, explain unfamiliar terms, and state limitations plainly. Prefer natural sentences over repeated slogans, inflated claims, or internal implementation notes. Keep the catalog summaries and React guide consistent; the catalog reads its API guidance from that guide.

## Site color and motion

Selected segmented controls use the shared persimmon accent; unselected choices use a quiet accent tint on neutral surfaces. `Status` colors keep their status meaning, with the deeper persimmon text shade for running states. Package tokens and component CSS apply these roles everywhere, including canonical previews, keyboard focus and forced-color styles. Page entrances use 320–360ms easing with short staggers; controls settle in 160ms. The home demo no longer waits through long stagger delays. Reduced motion removes animation and transitions.

Component details show the live example, code, and API table. The extra usage-notes disclosure is hidden for now; the React guide and Storybook links still provide the full documentation.

## Site palette

Both site themes use a monochrome foundation with one persimmon brand accent. Light mode uses chalk, white paper and slate text; dark mode uses graphite, silver text and recessed black fields. Surface brightness, rims and shadows distinguish panels, inputs and raised controls. Persimmon identifies primary actions, selected controls, focus and key editorial emphasis. Ordinary chrome, paper layers and navigation glyphs stay grayscale. The flower and composition artwork add a supporting illustration palette: persimmon, marigold and soft lilac. Success/error colors retain their semantic meaning, and code syntax retains its readable highlighting.

The palette lives in `packages/tokens/tokens.json`; `palette.css` maps site layout aliases to those native roles. Package theme scopes rebind aliases for nested previews and body portals. Primary fills use `--kb-color-action` with `--kb-color-action-fg`, readable accent text uses `--kb-color-accent-ink`, and segmented controls share the action pair in package CSS. `Card` exposes `--kb-card-face` and `--kb-card-shadow`: neutral sheen and shared raised edge light sit above a lower contact ledge and ambient shadow. Catalog and Playground grids retain these native materials at rest and on hover. Plain cards remain flat; the planner keeps its decorative paper layers. Local catalog palette/corner controls still reset without remounting previews.

| Role | Light | Dark |
| --- | --- | --- |
| Canvas | `#f5f6f8` | `#17191d` |
| Paper | `#ffffff` | `#252931` |
| Foreground | `#242831` | `#f2f4f8` |
| Secondary text | `#5d6572` | `#b9bfca` |
| Primary action | Persimmon `#ed5a24` with dark text | Persimmon `#ff8457` with dark text |
| Focus and selection | Persimmon, with visible outlines and state marks | Persimmon, with visible outlines and state marks |

Small labels and links use `--site-accent-ink`: a deeper persimmon in light mode and a lighter shade in dark mode. Bright action fills use dark labels. This keeps the accent vivid without sacrificing small-text contrast.

The planner retains layered paper and a quiet ledger backdrop. Its flower cycles persimmon, marigold and lilac across the petals, with a neutral center and dark outline. The existing completion state enriches all three petal colors while retaining the same palette. Supporting hues stay inside the illustration so primary actions and focus remain consistently persimmon. `Progress` uses persimmon until complete, then semantic success. Note focus feedback remains visible under reduced motion. System colors remain authoritative in forced-color mode.

## Keeping installation guidance current

The install builder, stylesheet import and generated standalone examples use the root package version through `setup-model.ts`. Release Please updates version blocks in the main README, usage guide and Storybook introduction. `scripts/release.ts` checks managed blocks against that version, rejects missing or malformed annotations, and prevents multiple version literals on one line because the upstream generic updater replaces only one. Historical compatibility thresholds remain outside managed blocks. Setup-model fixtures exercise future version bumps without changing the model. The root check also compiles complete React modules extracted from those three installation entry points, API recipes and specialized usage guides against the current component package, so removed exports and invalid usage fail validation.

Generated React examples import the bundled package stylesheet. No extra component theme stylesheet is needed. `/setup/themes/` explains the package defaults and theme selection. Existing component props stay compatible; `Card` adds face/shadow tokens and semantic colors add an accent-ink role. Current published packages include these defaults; historical releases retain their original styles.

## Site theme preference

On a fresh visit, page chrome follows `prefers-color-scheme`, including changes while the page is open. The synchronous bootstrap resolves the same preference before styles and application code load. An explicit `?theme=light|dark` takes priority over the saved `kbui.theme` choice; unknown values and unavailable storage fall back to the system setting. The header `Switch` chooses light or dark and saves that override. The footer’s System theme action removes the override and resumes live system updates. Links carry only explicit choices, so navigating in system dark mode does not pin a dark override. Catalog appearance updates retain preview state and do not turn a system change into a saved choice.

The install builder offers CSS tokens as part of the normal React install. Optional typed token names sit behind an explanatory disclosure, with Add/Remove typed tokens actions. Existing `tokens=1` links still include the matching optional package and open the explanation. This does not change the published package exports.

## Public Storybook scope

Production Storybook contains public MDX guides and canonical component stories only. Site screens, legacy restyle showcases and validation fixtures are maintained in `apps/storybook/stories` for opt-in local development and CI. `KBUI_STORYBOOK_INTERNAL=1` enables that scope; `dev:internal` provides the command. Default public builds exclude those modules, and `verify:catalog` rejects internal index entries while requiring all component docs and examples. Validation coverage remains active in the browser test scripts.

Component Accessibility sections read `catalog/accessibility-guides.ts`: implemented support, author responsibilities, verification procedures, and linked WCAG/APG sources. `catalog/AccessibilityReference.tsx` renders the contract; `e2e/component-docs.spec.ts` verifies the built sections. Shared requirements and test-record guidance live in `docs/guides/accessibility.md`.

`Popover` previews use surface alignment, a 480px minimum and reserved popup footprint. Their normal preview pane stays in page flow instead of using editor pane height caps; paired examples remain reachable through page scrolling. Centering a trigger alone in a small iframe can collapse its fields even when the surrounding page is large. The built preview gate opens Default and Controlled in their actual iframes, checks all fields/actions through clipping ancestors, exercises paired themes, and verifies immediate preferences plus keyboard Save/discard behavior.


### Shared recipe presentation

`catalog/content.ts` registers canonical guides, exact recipe source files, dependencies and CSF targets. `virtual:kbui-system` supplies `/recipes/` and thin public Storybook wrappers. `GuideContent` renders the same Markdown on both surfaces with host-relative links and raw HTML disabled. Existing component and Storybook URLs remain unchanged.

Run `bun run --cwd apps/storybook verify:recipes` against the combined static preview; set `RECIPE_SITE_URL` for a different base URL. These Chromium journeys run during `validate:site built`, covering 320/768/1280px, both themes, source discovery, history, refresh, invalid URLs, documentation links and draft retention. Recipes stay outside component counts.

### List-and-detail recipes

Inbox and ListDetail share the recipe registry, canonical guides, exact copyable files and existing public story IDs. Their URLs render live previews and copyable source. The [retired PageHeader and FormSection recipes](../../../docs/guides/components-and-recipes.md#retired-recipes) redirect to the package component pages through `retiredRecipes`, keeping the theme and hash. Inbox retains its packaged PageHeader import and lists its source, shared flow router and CSS. Flow drafts, history, context, save/reply recovery and resize focus checks remain in their existing stories.

### Request intake

RequestIntake is an independent recipe at `/recipes/?recipe=requestintake`, with public default story `recipes-requestintake--submit-request`. Its canonical [guide](../../../docs/guides/request-intake.md), registered model/CSS and thin MDX wrapper share exact source between website and Storybook. Searchable owner and optional reviewer selection retain the text draft; linked validation focuses ErrorSummary only on submission. Successful preparation displays native DescriptionList facts and explicit local-only Callout feedback, with edit and new-request actions. NumberField retains invalid quantities for linked correction under the demo 1–100 integer policy. FileInput retains original files by stable ID, allows repeated names and reports MIME/5 MiB/3-file rejections without losing accepted data; removal restores focus. These are application policies, with no upload or server record.

### Complete styling copies

Copy styling starts with the selected canonical React example, including imports, required props, state helpers and compound-component context. CSS mode appends the stylesheet section after the module; save that section in your stylesheet. Tailwind mode adds the active utility classes to the supported public part. Theme overrides, when present, also belong in your stylesheet. Copy code remains available for edits made in the component editor.

The catalog prepares source patches at build time; copying applies those patches immediately without loading a parser. Existing caller classes, unrelated slots and spread-prop order are retained. Each of the 63 family defaults has a required target and its CSS/Tailwind modules compile through `verify:code`. A composition that does not render its named family asks the reader to choose another example instead of inventing a component tag.

`component-style-anatomy.ts` declares the public member/slot and live selector together. Combobox includes its single and multiple-selection shells; MultiSelect and Textarea target their visible controls. The preview observes late portal nodes and retains styling across open/reopen and theme changes. Reset removes styles and classes added by the preview, including classes it reapplied after a caller removed them; pre-existing caller classes remain. Unknown anatomy rejects before creating a stylesheet or observer.

Run `StylingAnatomy.stories.tsx` for real field and portal lifecycle checks, both themes, CSS/Tailwind alignment, invalid-style recovery and managed reset. Existing catalog stories cover the iframe/editor boundary; copied-source compilation remains a separate proof.

## Component adoption map

Settings uses Fieldset and independent FormActions; failed field validation focuses ErrorSummary with links to explicit native Input IDs. Only submission requests summary focus, so editing or returning from Operations keeps current focus. Drafts, discard, pending save and server retry stay application-owned. Inbox uses Textarea for its labelled, five-row reply control, with scoped padding/control slots and one associated validation error. Reply labels follow the shared copy seam; delivery failures and errors for unrendered fields use the separate Callout. Both flow recipes retain the shared router and live-data seams. Per-thread drafts, whitespace validation, pending/failed delivery, resize/history/theme retention and reply-focus recovery retain their existing contracts. ListDetail keeps first-invalid-field focus. Both recipes and their existing public story IDs remain available. SettingsScreen, SkinComparison, Inbox and shared list/detail-flow stories supply the corresponding proof.

Read-only CodePanel bodies use CodeBlock with their existing build-time syntax tokens and exact source strings. The site retains disclosure, copy feedback, manual-copy recovery and source-change scroll reset. Its outer bar owns visible captions/actions; the block title supplies the source viewport's accessible name. Named public slots connect viewport focus and pre measurement through the block root ref. There is one copy control, one announcement and one source tab stop. Scoped tokens preserve the site palette and bounds. CodeEditor retains its separate HighlightedCode renderer.

GuideContent uses inline Code and CodeBlock for plain Markdown code nodes. The parser's exact text feeds each block; supported fence languages select highlighting, while unknown/unlabeled fences remain plain. Numbered source regions distinguish repeated fences without adding copy controls or announcements. A stable guide wrapper scopes typography and overflow. Site-owned content/line slots preserve literal newlines in rendered selection text for guides and CodePanel. Attributed fences retain the native pre/code adapter because block props cannot preserve attributes on the inner code element. Raw HTML stays disabled and guide links retain host-relative destinations. `GuideContent.stories.tsx` covers exact escaped/trailing text, unique source names, focus order and horizontal bounds; `guide-content.test.ts` covers attributed fallback and embedded navigation.

The shared frame uses Container for header/footer boundaries and Inline for navigation/actions. Site-scoped Container tokens retain the existing 1440px boundary and responsive page gutters. SiteLink renders the package Link and owns internal theme-query retention; external/Storybook and skip links retain their original destinations. The site-link class preserves brand chrome and anchor-button presentation. `SiteFrame.stories.tsx` verifies native props, theme/system reset, skip-link readability and responsive control geometry.

Home, Setup, Changelog and Recipes use Heading/Text while retaining native heading ranks, IDs and page classes. Inner-page boundaries and the landing page's primary sections use Container on the existing element, without adding nested gutters. The landing CTA keeps its separate panel inset and width policy. Release-note component links use SiteLink; version fragments retain their current-document destinations. Recipe implementations, planner artwork/state and source/copy presentation remain independently owned.

Catalog and playground page chrome use the same Container/Heading/Text composition; styling-panel headings and feedback use Heading/Text as well. Discovery and catalog browsing links retain themes through SiteLink, including native modified-click destinations. Specialized code editors, resizers, preview caching and state/history handlers retain their existing owners. Inner-page CSS owns block spacing; Container owns migrated widths/gutters. The legacy comparison screen keeps its boundary fallback until that separate composition is migrated.

Run `bun run --cwd apps/storybook verify:adoption` for the full adoption table, or add `--json` for structured rows. `catalog/adoption.ts` owns only adoption relationships: an existing composed source, purpose and focused Storybook play story, or an explicit pending destination. The loader derives canonical references, defaults and curated example IDs from the catalog and compares coverage with actual public exports. Recipes remain separate from the 63 package component families.

An adopted row requires a real public JSX binding in the named source and a resolving story with a play check, either in that module or directly importing it. Aliases count; type-only imports, unused imports, comments, source strings and shadowed bindings do not. These source contracts cannot prove that every runtime branch renders, that every assertion covers the named component, or that a complete page is accessible. Inspect the authored purpose and run the mapped browser stories when changing a composition. Site QA stories require `dev:internal` or the test runner; their proof IDs are not links into the public Storybook build.

Pending rows are work still to do, even when a component already has rich standalone stories. Inbox Textarea adoption is backed by its reply-and-draft proof; its local policy remains application-owned. Toolbar adoption is backed by the record header story and its keyboard proof; Fieldset adoption is backed by the Settings form. RequestIntake now supplies focused Callout, DescriptionList, Combobox, MultiSelect, Form, NumberField and FileInput adoption proof. Its intake-family contract runs seven task rules from `stories/intake-flow/`; guide files, policy and guarantees are generated from the same catalog and facts. Stat remains pending without a connected proof story. Existing component demonstrations alone do not close those gaps.

`stories/adoption-source.test.ts` runs in `bun run check` and rejects missing/obsolete coverage, stale source/story references, unrelated proof modules, removed play checks and import-only evidence. Keep this map current as compositions change; the report is generated from it, with no second hand-maintained inventory.
