import { appendFileSync } from "node:fs";
import { basename } from "node:path";
import type { Reporter, TestCase, TestResult } from "playwright/types/testReporter";

export default class SpecReporter implements Reporter {
  private readonly specs = new Set<string>();
  onTestEnd(test: TestCase, result: TestResult) {
    if (result.status !== "skipped")
      this.specs.add(`${test.parent.project()?.name} / ${basename(test.location.file)}`);
  }
  onEnd() {
    const summary = process.env.GITHUB_STEP_SUMMARY;
    if (summary && this.specs.size)
      appendFileSync(
        summary,
        `\n### Playwright specs run\n\n${[...this.specs]
          .sort()
          .map((spec) => `- ${spec}`)
          .join("\n")}\n`,
      );
  }
}
