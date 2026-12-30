import { fileURLToPath } from "node:url";
import * as kbui from "@kb.ui/react";
import * as motion from "@kb.ui/react/motion";
import { tokens } from "@kb.ui/tokens";
import * as theme from "@kb.ui/tokens/theme";

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const markup = renderToStaticMarkup(createElement(kbui.Button, { disabled: true }, "Save"));
if (!markup.includes("<button") || !markup.includes("disabled") || !markup.includes(">Save<"))
  throw new Error("Disabled Button did not render");

if (!tokens.white) throw new Error("Missing token export");
const missing = ["Button", "Dialog", "Input", "Status", "Card", "Grid", "kb"].filter(
  (name) => !(name in kbui),
);
if (missing.length) throw new Error(`@kb.ui/react is missing ${missing.join(", ")}`);

const motionMissing = ["SPRINGS", "stepSpring", "useSpringValue", "usePointerLight"].filter(
  (name) => !(name in motion),
);
if (motionMissing.length) {
  throw new Error(`@kb.ui/react/motion is missing ${motionMissing.join(", ")}`);
}
const settled = motion.stepSpring(
  { value: 0, velocity: 0, settled: false },
  1,
  motion.SPRINGS.press,
  0.1,
  true,
);
if (settled.value !== 1) throw new Error("@kb.ui/react/motion stepSpring did not snap");

const themeMissing = [
  "createThemeScheme",
  "isForbiddenLeadHue",
  "clampOklchToSrgb",
  "contrastRatio",
].filter((name) => !(name in theme));
if (themeMissing.length) {
  throw new Error(`@kb.ui/tokens/theme is missing ${themeMissing.join(", ")}`);
}
const scheme = theme.createThemeScheme({ id: "cobalt", leadHue: 262 });
if (!scheme.toCss().includes("@layer kbui.overrides")) {
  throw new Error("@kb.ui/tokens/theme toCss did not emit @layer kbui.overrides");
}

const styles = fileURLToPath(import.meta.resolve("@kb.ui/react/styles.css"));
if (!Bun.file(styles).size) throw new Error(`${styles} is empty`);

console.log(`@kb.ui/react and its stylesheet installed on ${process.platform}`);

for (const asset of ["@kb.ui/react/check-versions", "@kb.ui/tokens/tokens.css"]) {
  if (!Bun.file(fileURLToPath(import.meta.resolve(asset))).size)
    throw new Error(`Missing ${asset}`);
}
await Bun.file(fileURLToPath(import.meta.resolve("@kb.ui/tokens/tokens.json"))).json();

const components = process.argv.slice(2);
if (components.length) {
  for (const file of [
    "styles.css",
    "reset.css",
    ...components.map((file) => `components/${file}`),
  ]) {
    const path = fileURLToPath(import.meta.resolve(`@kb.ui/css/${file}`));
    if (!Bun.file(path).size) throw new Error(`${path} is empty`);
  }
}
