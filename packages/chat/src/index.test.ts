import { expect, test } from "bun:test";
import pkg from "../package.json";
import viteConfig from "../vite.config";

test("@kb.ui/chat depends on @kb.ui/chat-core and declares React + @kb.ui/react peers", () => {
  expect(pkg.name).toBe("@kb.ui/chat");
  expect(pkg.dependencies).toEqual({ "@kb.ui/chat-core": "workspace:*" });
  expect(pkg.peerDependencies).toEqual({
    react: ">=19",
    "@kb.ui/react": ">=0.15.0 <1.0.0",
  });
  expect(pkg.scripts.build).toBe("vite build && tsc -p tsconfig.build.json");
  const externals = viteConfig.build?.rollupOptions?.external;
  expect(Array.isArray(externals)).toBe(true);
  const patterns = (externals as RegExp[]).map((entry) => entry.source);
  expect(patterns).toContain("^react($|\\/)");
  expect(patterns).toContain("^react-dom($|\\/)");
  expect(patterns).toContain("^@kb\\.ui\\/chat-core($|\\/)");
  expect(patterns).toContain("^@kb\\.ui\\/react($|\\/)");
});

test("@kb.ui/chat built entry exports Chat, Root, Thread, Composer, ActivityGroup, and ReturnHeader at runtime", async () => {
  const built = await import("../dist/index.js");
  expect(typeof built.Chat).toBe("function");
  expect(built.Chat.Root).toBe(built.Root);
  expect(built.Chat.Thread).toBe(built.Thread);
  expect(built.Chat.Composer).toBe(built.Composer);
  expect(built.Chat.ActivityGroup).toBe(built.ActivityGroup);
  expect(built.Chat.ReturnHeader).toBe(built.ReturnHeader);
  expect(built.Chat.ReviewCard).toBe(built.ReviewCard);
  expect(built.Chat.Change).toBe(built.Change);
  expect(built.Chat.EvidenceStrip).toBe(built.EvidenceStrip);
  expect(built.Chat.CoverageRuler).toBe(built.CoverageRuler);
  expect(built.Chat.PasteChip).toBe(built.PasteChip);
  expect(built.Chat.PasteView).toBe(built.PasteView);
  expect(built.Chat.SentMessage).toBe(built.SentMessage);
  expect(typeof built.Root).toBe("function");
  expect(typeof built.Thread).toBe("function");
  expect(typeof built.Composer).toBe("function");
  expect(typeof built.ActivityGroup).toBe("function");
  expect(typeof built.useChatContext).toBe("function");
  expect(typeof built.ReturnHeader).toBe("function");
  expect(typeof built.ReviewCard).toBe("function");
  expect(typeof built.Change).toBe("function");
  expect(typeof built.EvidenceStrip).toBe("function");
  expect(typeof built.CoverageRuler).toBe("function");
  expect(typeof built.PasteChip).toBe("function");
  expect(typeof built.PasteView).toBe("function");
  expect(typeof built.SentMessage).toBe("function");
  expect(typeof built.coveragePositions).toBe("function");
  expect(typeof built.summarizeReturn).toBe("function");
});
