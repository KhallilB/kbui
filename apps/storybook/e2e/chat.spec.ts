import { expect, type Page, test } from "playwright/test";
import {
  advanceChatClock,
  chatClockMs,
  chatDetailPane,
  chatJumpButton,
  chatReturnHeader,
  chatRoot,
  chatScroller,
  openChatScript,
  sampleFrames,
  waitForFrames,
} from "./chat-kit.ts";
import { internalStorybookURL as storybookOrigin } from "./urls.ts";

test("scripted conversation runs on the controllable clock in wide layout and holds reading position", async ({
  page,
}) => {
  await openChatScript(page);
  await expect(chatRoot(page)).toHaveAttribute("data-layout", "wide");
  expect(await chatClockMs(page)).toBe(0);

  const scroller = chatScroller(page);
  await expect(page.locator(".kb-chat-turn")).toHaveCount(8);

  // Advance one beat while following the bottom: the new turn lands and the thread stays at the end.
  await advanceChatClock(page, 250);
  expect(await chatClockMs(page)).toBe(250);
  await expect(page.locator(".kb-chat-turn")).toHaveCount(9);
  await expect
    .poll(() => scroller.evaluate((el) => el.scrollHeight - el.clientHeight - el.scrollTop))
    .toBeLessThan(3);

  // Scroll up like a reader and verify every animation frame holds position while later turns arrive.
  await scroller.hover();
  await page.mouse.wheel(0, -180);
  await expect
    .poll(() => scroller.evaluate((el) => el.scrollHeight - el.clientHeight - el.scrollTop))
    .toBeGreaterThan(80);
  await expect(chatJumpButton(page)).toBeVisible();

  const anchorSelector = await scroller.evaluate((box) => {
    const boxTop = box.getBoundingClientRect().top;
    const turns = [...box.querySelectorAll<HTMLElement>(".kb-chat-turn")];
    const index = turns.findIndex((turn) => turn.getBoundingClientRect().bottom > boxTop + 1);
    return `.kb-chat-turn:nth-of-type(${Math.max(1, index + 1)})`;
  });

  const holdReport = await sampleFrames(page, anchorSelector, async () => {
    await advanceChatClock(page, 250);
    await expect(page.locator(".kb-chat-turn")).toHaveCount(10);
    await advanceChatClock(page, 250);
    await advanceChatClock(page, 250);
    await expect(chatReturnHeader(page)).toBeVisible();
    await waitForFrames(page, 6);
  });

  expect(holdReport.frames).toBeGreaterThan(5);
  expect(holdReport.maxDelta).toBeLessThanOrEqual(1);
  expect(holdReport.shifts).toEqual([]);

  // Open the review detail from the return header, close with Escape, then jump back to latest.
  const showReview = chatReturnHeader(page).getByRole("button", { name: "Show me" });
  await showReview.click();
  await expect(chatDetailPane(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(chatDetailPane(page)).toBeHidden();
  await expect(showReview).toBeFocused();

  await expect(chatJumpButton(page)).toHaveText(/Jump to review/);
  await chatJumpButton(page).click();
  await expect
    .poll(() => scroller.evaluate((el) => el.scrollHeight - el.clientHeight - el.scrollTop))
    .toBeLessThan(3);
  await expect(chatRoot(page).locator(".kb-chat-jump")).toHaveAttribute("data-shown", "false");
});

test("frame sampler catches a deliberate 2px jump lasting one frame and reports nothing when still", async ({
  page,
}) => {
  await openChatScript(page);
  const selector = ".kb-chat-turn:nth-of-type(1)";
  const target = page.locator(selector);
  await expect(target).toBeVisible();

  const still = await sampleFrames(page, selector, async () => {
    await waitForFrames(page, 12);
  });
  expect(still.frames).toBeGreaterThanOrEqual(10);
  expect(still.maxDelta).toBe(0);
  expect(still.shifts).toEqual([]);

  const beforeTop = await target.evaluate((el) => el.getBoundingClientRect().top);

  const jumped = await sampleFrames(page, selector, async () => {
    await target.evaluate(
      (el) =>
        new Promise<void>((resolve) => {
          requestAnimationFrame(() => {
            el.style.transform = "translateY(2px)";
            requestAnimationFrame(() => {
              el.style.transform = "";
              requestAnimationFrame(() => resolve());
            });
          });
        }),
    );
    await waitForFrames(page, 4);
  });

  const afterTop = await target.evaluate((el) => el.getBoundingClientRect().top);
  expect(afterTop).toBe(beforeTop);
  expect(jumped.frames).toBeGreaterThanOrEqual(5);
  expect(jumped.maxDelta).toBeGreaterThanOrEqual(2);
  expect(jumped.shifts).toHaveLength(1);
  expect(jumped.shifts[0]?.deltaTop).toBeGreaterThanOrEqual(2);
});

async function openWideLayoutStory(page: Page, theme: "light" | "dark" = "light") {
  await page.goto(
    `${storybookOrigin}/iframe.html?id=site-chat-wide-layout--default&viewMode=story&globals=theme:${theme}`,
  );
  await expect(chatRoot(page)).toBeVisible();
  await page.waitForFunction((mode) => document.documentElement.dataset.theme === mode, theme);
}

async function boxOf(page: Page, testId: string) {
  const box = await page.getByTestId(testId).boundingBox();
  if (!box) throw new Error(`Missing box for ${testId}`);
  return box;
}

async function measureAnswerLines(page: Page, testId: string) {
  return page.getByTestId(testId).evaluate((el) => {
    const lines: string[] = [];
    for (const p of el.querySelectorAll("p")) {
      const node = p.firstChild;
      if (!node || node.nodeType !== Node.TEXT_NODE) continue;
      const text = node.textContent ?? "";
      const range = document.createRange();
      let [lastTop, start] = [null as number | null, 0];
      for (let i = 0; i < text.length; i++) {
        range.setStart(node, i);
        range.setEnd(node, i + 1);
        const r = range.getBoundingClientRect();
        if (r.width === 0 && r.height === 0) continue;
        const top = Math.round(r.top);
        if (lastTop === null) [lastTop, start] = [top, i];
        else if (Math.abs(top - lastTop) > 2) {
          lines.push(text.slice(start, i).trimEnd());
          [lastTop, start] = [top, i];
        }
      }
      if (lastTop !== null) lines.push(text.slice(start).trimEnd());
    }
    return { width: Math.round(el.getBoundingClientRect().width * 10) / 10, lines };
  });
}

async function paneMotion(page: Page) {
  return chatDetailPane(page).evaluate((el) => {
    const cs = getComputedStyle(el);
    const tx =
      cs.translate && cs.translate !== "none" ? Math.abs(Number.parseFloat(cs.translate)) : 0;
    const rawDuration = cs.animationDuration.trim();
    const durationMs = rawDuration.endsWith("ms")
      ? Number.parseFloat(rawDuration)
      : Number.parseFloat(rawDuration) * 1000;
    return {
      animationName: cs.animationName,
      durationMs,
      travel: Number.parseFloat(cs.getPropertyValue("--kb-chat-axis-travel")),
      tx,
    };
  });
}

test.describe("wide two-column layout", () => {
  test("AC-001: at 900, 1200, and 1440px an answer keeps the same width and line breaks, with other spanning both columns", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 900, height: 720 });
    await openWideLayoutStory(page);
    await expect(chatRoot(page)).toHaveAttribute("data-layout", "wide");

    const baseline = await measureAnswerLines(page, "a-1");
    expect(baseline.width).toBeCloseTo(480, 0);

    for (const width of [900, 1200, 1440]) {
      await page.setViewportSize({ width, height: 720 });
      await chatScroller(page).evaluate((box) => {
        box.scrollTop = 0;
      });
      await waitForFrames(page, 3);

      const [q1, a1, q2, a2, other] = await Promise.all([
        boxOf(page, "q-1"),
        boxOf(page, "a-1"),
        boxOf(page, "q-2"),
        boxOf(page, "a-2"),
        boxOf(page, "o-1"),
      ]);
      expect(q1.x + q1.width).toBeLessThanOrEqual(a1.x);
      expect(Math.abs(q1.y - a1.y)).toBeLessThanOrEqual(2);
      expect(q2.x + q2.width).toBeLessThanOrEqual(a2.x);
      expect(Math.abs(q2.y - a2.y)).toBeLessThanOrEqual(2);
      expect(other.x).toBeLessThanOrEqual(q1.x + 1);
      expect(other.x + other.width).toBeGreaterThanOrEqual(a1.x + a1.width - 1);

      const measured = await measureAnswerLines(page, "a-1");
      expect(Math.abs(measured.width - baseline.width)).toBeLessThanOrEqual(1);
      expect(measured.lines).toEqual(baseline.lines);
    }
  });

  test("AC-002: the question stays visible beside an answer taller than the view until that answer ends", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1200, height: 560 });
    await openWideLayoutStory(page);
    const scroller = chatScroller(page);

    const metrics = await scroller.evaluate((box) => {
      const a2 = box.querySelector<HTMLElement>('[data-testid="a-2"]');
      const q2Turn = a2?.closest(".kb-chat-turn")?.previousElementSibling as HTMLElement | null;
      if (!a2 || !q2Turn) throw new Error("Missing tall exchange");
      return {
        viewHeight: box.clientHeight,
        answerHeight: a2.getBoundingClientRect().height,
        turnTop: q2Turn.offsetTop,
      };
    });
    expect(metrics.answerHeight).toBeGreaterThan(metrics.viewHeight);

    await scroller.evaluate(
      (box, y) => {
        box.scrollTop = y;
      },
      metrics.turnTop + Math.round(metrics.answerHeight * 0.5),
    );
    await waitForFrames(page, 3);

    const pinned = await scroller.evaluate((box) => {
      const br = box.getBoundingClientRect();
      const q2 = box.querySelector<HTMLElement>('[data-testid="q-2"]');
      const q2Meta = box.querySelector<HTMLElement>('[data-testid="q-2-meta"]');
      const a2 = box.querySelector<HTMLElement>('[data-testid="a-2"]');
      if (!q2 || !q2Meta || !a2) throw new Error("Missing q-2/q-2-meta/a-2");
      const [qr, mr, ar] = [
        q2.getBoundingClientRect(),
        q2Meta.getBoundingClientRect(),
        a2.getBoundingClientRect(),
      ];
      return {
        qTop: qr.top - br.top,
        qBottom: qr.bottom - br.top,
        metaTop: mr.top - br.top,
        metaBottom: mr.bottom - br.top,
        aTop: ar.top - br.top,
        aBottom: ar.bottom - br.top,
        view: br.height,
      };
    });
    expect(pinned.aTop).toBeLessThan(0);
    expect(pinned.aBottom).toBeGreaterThan(pinned.view * 0.25);
    expect(pinned.qTop).toBeGreaterThanOrEqual(20);
    expect(pinned.qTop).toBeLessThanOrEqual(32);
    expect(pinned.metaTop).toBeGreaterThanOrEqual(pinned.qBottom - 1);
    expect(pinned.metaBottom).toBeLessThanOrEqual(pinned.view);

    await scroller.evaluate((box) => {
      box.scrollTop = box.scrollHeight - box.clientHeight;
    });
    await waitForFrames(page, 3);

    const afterEnd = await scroller.evaluate((box) => {
      const br = box.getBoundingClientRect();
      const q2 = box.querySelector<HTMLElement>('[data-testid="q-2"]');
      const a2 = box.querySelector<HTMLElement>('[data-testid="a-2"]');
      if (!q2 || !a2) throw new Error("Missing q-2/a-2");
      return {
        qBottom: q2.getBoundingClientRect().bottom - br.top,
        aBottom: a2.getBoundingClientRect().bottom - br.top,
      };
    });
    expect(afterEnd.qBottom).toBeLessThanOrEqual(afterEnd.aBottom + 2);
  });

  test("AC-003: opening evidence at 1200px folds to one column without narrowing the answer and restores both columns with the same turn in view", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1200, height: 720 });
    await openWideLayoutStory(page);
    const inspectBtn = page.getByRole("button", { name: "Inspect evidence" });
    await inspectBtn.scrollIntoViewIfNeeded();
    await waitForFrames(page, 3);

    const beforeLines = await measureAnswerLines(page, "a-3");
    const [beforeQ3, beforeA3] = await Promise.all([boxOf(page, "q-3"), boxOf(page, "a-3")]);
    expect(beforeQ3.x + beforeQ3.width).toBeLessThanOrEqual(beforeA3.x);

    await inspectBtn.click();
    await expect(chatDetailPane(page)).toBeVisible();
    await waitForFrames(page, 4);

    const paneBox = await chatDetailPane(page).boundingBox();
    expect(Math.abs((paneBox?.width ?? 0) - 640)).toBeLessThanOrEqual(2);

    const [foldedQ3, foldedA3] = await Promise.all([boxOf(page, "q-3"), boxOf(page, "a-3")]);
    expect(foldedQ3.y + foldedQ3.height).toBeLessThanOrEqual(foldedA3.y + 1);

    const foldedLines = await measureAnswerLines(page, "a-3");
    expect(Math.abs(foldedLines.width - beforeLines.width)).toBeLessThanOrEqual(1);
    expect(foldedLines.lines).toEqual(beforeLines.lines);

    await page.getByRole("button", { name: "Close Evidence" }).click();
    await expect(chatDetailPane(page)).toBeHidden();
    await waitForFrames(page, 4);

    const [restoredQ3, restoredA3] = await Promise.all([boxOf(page, "q-3"), boxOf(page, "a-3")]);
    expect(restoredQ3.x + restoredQ3.width).toBeLessThanOrEqual(restoredA3.x);

    const turnInView = await chatScroller(page).evaluate((box) => {
      const br = box.getBoundingClientRect();
      const o1 = box.querySelector<HTMLElement>('[data-testid="o-1"]');
      if (!o1) return false;
      const r = o1.getBoundingClientRect();
      return r.bottom > br.top && r.top < br.bottom;
    });
    expect(turnInView).toBe(true);
  });

  test("AC-004: evidence slides <= 32px, only fades under prefers-reduced-motion, and Escape restores focus or stays in message field", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1200, height: 720 });
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await openWideLayoutStory(page);

    const inspectBtn = page.getByRole("button", { name: "Inspect evidence" });
    const messageField = page.getByRole("textbox", { name: "Message" });
    const pane = chatDetailPane(page);

    await inspectBtn.click();
    await expect(pane).toBeVisible();
    const normal = await paneMotion(page);
    expect(normal.animationName).toBe("kb-chat-pane-in");
    expect(normal.durationMs).toBeGreaterThan(0);
    expect(normal.travel).toBeGreaterThan(0);
    expect(normal.travel).toBeLessThanOrEqual(32);
    expect(normal.tx).toBeLessThanOrEqual(32);

    await page.keyboard.press("Escape");
    await expect(pane).toBeHidden();
    await expect(inspectBtn).toBeFocused();

    await inspectBtn.click();
    await expect(pane).toBeVisible();
    await messageField.click();
    await expect(messageField).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(pane).toBeHidden();
    await expect(messageField).toBeFocused();

    await page.emulateMedia({ reducedMotion: "reduce" });
    await inspectBtn.click();
    await expect(pane).toBeVisible();
    const reduced = await paneMotion(page);
    expect(reduced.animationName).toBe("kb-chat-pane-in");
    expect(reduced.durationMs).toBeGreaterThan(0);
    expect(reduced.durationMs).toBeLessThanOrEqual(120);
    expect(reduced.travel).toBe(0);
    expect(reduced.tx).toBe(0);
  });
});
