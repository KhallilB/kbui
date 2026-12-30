# @kb.ui/tokens

Shared colors, spacing, typography, and component values for kbui. Edit `tokens.json` to generate CSS variables and a typed object of their names.

Published defaults use monochrome light/dark surfaces with a persimmon accent and shared tactile materials.

Most projects do not import this package directly, because `@kb.ui/react/styles.css` and `@kb.ui/css/styles.css` already include the generated CSS. Install it when you need the typed names, or the variables without the rest of the stylesheet.

Use `--kb-stepper-gap` to space workflow steps and `--kb-command-palette-width` to size the search dialog. Both inherit from the theme around the rendered component.

## Installation and use

For tokens without component styles:

```sh
npm install @kb.ui/tokens
```

If your app also uses React or CSS packages, use the [matching install command](https://kbui.kcb.pro/setup/?tokens=1) and keep React, CSS and tokens on the same version. Package managers install tokens like any other npm dependency.

```ts
import { tokens } from "@kb.ui/tokens";

tokens.color.accent; // "--kb-color-accent"
```

Wrap names in `var()` when using them as styles, for example ``color: `var(${tokens.color.accent})` ``. Importing the object does not load CSS.

If your app does not load the full React or CSS stylesheet, import `@kb.ui/tokens/tokens.css` once to define the variables. JSON consumers can import `@kb.ui/tokens/tokens.json`. The [usage guide](https://github.com/KhallilB/kbui/blob/v0.17.0/docs/guides/using-kbui.md#choosing-packages) explains which package to choose.

## Exports

| Import | `File` | Contents |
|---|---|---|
| `@kb.ui/tokens/tokens.css` | `dist/tokens.css` | All variables on `:root`; theme-dependent variables rebound on `[data-theme="light"]` and `[data-theme="dark"]`, plus a system-setting fallback and system-color overrides for tokens with a `kb.forced` value under `forced-colors: active` |
| `@kb.ui/tokens` | `dist/tokens.js`, `dist/tokens.d.ts` | `tokens`, a nested read-only object of variable names |
| `@kb.ui/tokens/theme` | `dist/theme.js`, `dist/theme.d.ts` | Zero-dependency OKLCH theme builder (`createThemeScheme`, `isForbiddenLeadHue`, `clampOklchToSrgb`, `contrastRatio`) |
| `@kb.ui/tokens/tokens.json` | `tokens.json` | The source file |

## Build and test

```bash
bun run --cwd packages/tokens build
bun run --cwd packages/tokens test
```

The build rejects a token file that:

- contains an alias, such as `{blue.600}`, pointing at a token that does not exist
- forms an alias cycle within the effective light, dark, or forced-colors mode graph
- uses an unsupported `$type`, a malformed CSS value for its `$type`, or an incompatible alias target `$type`
- has two paths that produce the same variable name
- uses a key with characters other than letters, digits, `_` and `-`
- has a `$value` that is not a string

Try the [paper theme](https://github.com/KhallilB/kbui/blob/main/docs/guides/restyling.md#paper-theme) to scope display type, keyboard focus and button paint to one light region. The [attention colors](https://github.com/KhallilB/kbui/blob/main/docs/tokens.md#attention-colors) signal a required action.

[`docs/tokens.md`](https://github.com/KhallilB/kbui/blob/v0.17.0/docs/tokens.md) explains the CSS-native DTCG-inspired format, token kinds, naming and dark mode.
