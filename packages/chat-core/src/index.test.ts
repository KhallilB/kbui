import { expect, test } from "bun:test";
import pkg from "../package.json";

test("@kb.ui/chat-core declares zero runtime dependencies", () => {
  expect(pkg.name).toBe("@kb.ui/chat-core");
  expect("dependencies" in pkg).toBe(false);
});
