import { describe, expect, test } from "bun:test";
import { rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { loadCatalogSources } from "../apps/storybook/catalog/source";
import { measurePerformanceBaseline, resolveTempOutputPath } from "./perf-measure";

describe("perf-measure", () => {
  test("rejects output paths inside tracked repository root and allows temporary paths", () => {
    const repoRoot = process.cwd();
    expect(() => resolveTempOutputPath(join(repoRoot, "perf-results.json"), repoRoot)).toThrow(
      /outside tracked repository/,
    );
    const defaultOut = resolveTempOutputPath(undefined, repoRoot);
    expect(defaultOut.startsWith(tmpdir())).toBe(true);
  });

  test("records repeatable token, CSS, catalog, consumer, editing, and retention metrics outside tracked source", async () => {
    const outPath = join(tmpdir(), `kbui-perf-test-${Date.now()}.json`);
    try {
      const report = await measurePerformanceBaseline({
        outPath,
        editIterations: 12,
      });

      expect(report.environment.gitRevision).toMatch(/^[0-9a-f]{40}$/);
      expect(report.environment.bunVersion).toBeTruthy();

      const root = join(import.meta.dir, "..");
      const read = (path: string) => Bun.file(join(root, path)).text();
      const tokens = await read("packages/tokens/dist/tokens.css");
      const styles = await read("packages/css/dist/styles.css");
      const selective = [
        tokens,
        await read("packages/css/dist/reset.css"),
        await read("packages/css/dist/components/button.css"),
      ].join("\n");
      const catalog = loadCatalogSources();
      expect(report.tokensAndCss.tokenDefinitionsCount).toBe(
        (await read("packages/tokens/tokens.json")).match(/"\$value"\s*:/g)?.length ?? 0,
      );
      expect(report.catalog.entriesCount).toBe(catalog.length);
      expect(report.catalog.storiesCount).toBe(catalog.flatMap((entry) => entry.stories).length);
      for (const [metric, content] of [
        [report.tokensAndCss.tokenCss, tokens],
        [report.tokensAndCss.completeComponentCss, styles],
        [report.tokensAndCss.selectiveButtonCss, selective],
        [report.catalog.fullPayload, JSON.stringify(catalog)],
      ] as const) {
        expect(metric.rawBytes).toBe(Buffer.byteLength(content));
        expect(metric.gzipBytes).toBe(gzipSync(content).byteLength);
      }
      expect(report.consumer.externalizedPeers).toContain("react");
      for (const bundle of [
        report.consumer.appBundledWithDeps,
        report.consumer.appExternalized,
        report.consumer.buttonBarrelExternalized,
      ]) {
        expect(bundle.rawBytes).toBeGreaterThan(0);
        expect(bundle.gzipBytes).toBeGreaterThan(0);
      }
      expect(report.editingAndRetention.highlightDistinctEdits.iterations).toBe(12);
      expect(report.editingAndRetention.highlightDistinctEdits.warmMedianMs).toBeGreaterThanOrEqual(
        0,
      );
      expect(report.editingAndRetention.previewRetention.maxRetainedEntries).toBe(6);
      expect(report.editingAndRetention.previewRetention.abaPreservedEntry).toBe(true);

      const persisted = await Bun.file(outPath).json();
      expect(persisted).toEqual(report);
      expect(persisted).not.toHaveProperty("budgets");
    } finally {
      await rm(outPath, { force: true });
    }
  }, 30_000); // Full catalog and four consumer builds need CI integration-test time.
});
