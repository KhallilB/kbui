import { fileURLToPath } from "node:url";
import { buildCss } from "../src/build";

const src = fileURLToPath(new URL("../src/", import.meta.url));
const dist = fileURLToPath(new URL("../dist/", import.meta.url));
await buildCss(src, dist);
console.log("css: built dist/styles.css");
