import { expect, test } from "bun:test";
import pkg from "../package.json";

test("@kb.ui/chat depends on @kb.ui/chat-core and declares React + @kb.ui/react peers", () => {
  expect(pkg.name).toBe("@kb.ui/chat");
  expect(pkg.dependencies).toEqual({ "@kb.ui/chat-core": "workspace:*" });
  expect(pkg.peerDependencies).toEqual({
    react: ">=19",
    "@kb.ui/react": ">=0.15.0 <1.0.0",
  });
});
