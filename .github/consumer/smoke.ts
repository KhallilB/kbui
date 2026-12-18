// Runtime half of the install check; app.tsx covers types.
import { fileURLToPath } from "node:url";
import * as kbui from "@kb.ui/react";
import * as motion from "@kb.ui/react/motion";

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

const styles = fileURLToPath(import.meta.resolve("@kb.ui/react/styles.css"));
if (!Bun.file(styles).size) throw new Error(`${styles} is empty`);

console.log(`@kb.ui/react and its stylesheet installed on ${process.platform}`);
