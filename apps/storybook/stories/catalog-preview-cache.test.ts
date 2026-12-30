import { expect, test } from "bun:test";
import { previewUrl } from "../site/catalog-model";
import {
  createPreviewCache,
  markPreviewReady,
  requestPreview,
} from "../site/catalog-preview-cache";

const request = (id: string, generation = 0, theme = "light") => ({
  src: `/iframe.html?id=${id}&globals=previewTheme:${theme}&embed=true`,
  title: id,
  layout: { width: 520, minimum: 96 },
  generation,
});
test("returning to a cached state preserves its document identity", () => {
  let cache = createPreviewCache(request("a"));
  cache = markPreviewReady(cache, cache.requested);
  const original = cache.requested;
  cache = requestPreview(cache, request("b"));
  cache = markPreviewReady(cache, cache.requested);
  cache = requestPreview(cache, request("a"));
  expect(cache.requested).toBe(original);
  expect(cache.displayed).toBe(original);
  expect(cache.entries).toHaveLength(2);
});
test("theme changes do not create or navigate preview documents", () => {
  const cache = createPreviewCache(request("a"));
  expect(requestPreview(cache, request("a", 0, "dark"))).toBe(cache);
});
test("late completion cannot replace the current requested state", () => {
  let cache = createPreviewCache(request("a"));
  const a = cache.requested;
  cache = requestPreview(cache, request("b"));
  const b = cache.requested;
  cache = markPreviewReady(cache, b);
  cache = markPreviewReady(cache, a);
  expect(cache.displayed).toBe(b);
});
test("reload replaces only the selected state after readiness", () => {
  let cache = createPreviewCache(request("a"));
  cache = markPreviewReady(cache, cache.requested);
  const old = cache.displayed;
  cache = requestPreview(cache, request("a", 1));
  expect(cache.requested).not.toBe(old);
  expect(cache.displayed).toBe(old);
  cache = markPreviewReady(cache, cache.requested);
  expect(cache.entries).toHaveLength(1);
});
test("least-recently-used eviction caps documents at six without evicting displayed preview", () => {
  let cache = createPreviewCache(request("a"));
  cache = markPreviewReady(cache, cache.requested);
  const displayed = cache.displayed;
  for (const id of ["b", "c", "d", "e", "f", "b", "g"]) cache = requestPreview(cache, request(id));
  expect(cache.entries).toHaveLength(6);
  expect(cache.entries.some((entry) => entry.id === displayed)).toBe(true);
  expect(cache.entries.map((entry) => entry.title)).toContain("b");
  expect(cache.entries.map((entry) => entry.title)).not.toContain("c");
});

test("encoded theme changes reuse the preview", () => {
  const encoded = (theme: string) => ({
    ...request("a"),
    src: request("a", 0, theme).src.replace(":", "%3A"),
  });
  const cache = createPreviewCache(encoded("light"));
  expect(requestPreview(cache, encoded("dark"))).toBe(cache);
});

test("preview URLs preserve relative roots and isolate story IDs from query parameters", () => {
  expect(previewUrl("../storybook/", "a&b")).toBe(
    "../storybook/iframe.html?id=a%26b&viewMode=story&embed=true",
  );
  expect(previewUrl("./", "a", { theme: "dark" })).toBe(
    "./iframe.html?id=a&viewMode=story&globals=previewTheme%3Adark&embed=true",
  );
});
