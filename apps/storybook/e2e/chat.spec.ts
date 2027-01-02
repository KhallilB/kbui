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
  // Wait for WebKit wheel momentum to settle before sampling hold frames.
  await waitForFrames(page, 6);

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

for (const distance of [12, 140] as const) {
  test(`AC-001/AC-002: scrolling up ${distance}px mid-run holds anchor <= 1px through streaming and folds above/below, and finishing never pulls reader away`, async ({
    page,
  }) => {
    await openChatScript(page, "light", "site-chat-script--scroll-hold");
    const scroller = chatScroller(page);
    await expect
      .poll(() => scroller.evaluate((el) => el.scrollHeight - el.clientHeight))
      .toBeGreaterThan(200);
    await expect
      .poll(() => scroller.evaluate((el) => el.scrollHeight - el.clientHeight - el.scrollTop))
      .toBeLessThan(3);

    await scroller.hover();
    await page.mouse.wheel(0, -distance);
    await expect
      .poll(() => scroller.evaluate((el) => el.scrollHeight - el.clientHeight - el.scrollTop))
      .toBeGreaterThanOrEqual(distance - 2);
    await waitForFrames(page, 4);

    const anchorSelector = await scroller.evaluate((box) => {
      const boxTop = box.getBoundingClientRect().top;
      const turns = [...box.querySelectorAll<HTMLElement>(".kb-chat-turn")].filter(
        (t) => t.dataset.kind !== "earlier",
      );
      const match = turns.find((t) => t.getBoundingClientRect().bottom > boxTop + 1) ?? turns[0];
      const all = [...box.querySelectorAll<HTMLElement>(".kb-chat-turn")];
      return `.kb-chat-turn:nth-of-type(${Math.max(1, all.indexOf(match as HTMLElement) + 1)})`;
    });

    // Confirm the folding activity above is genuinely above the viewport before sampling.
    const aboveBottom = await page
      .locator(".kb-chat-activity")
      .first()
      .evaluate((el) => {
        const box = el.closest(".kb-chat-scroll") as HTMLElement;
        return el.getBoundingClientRect().bottom - box.getBoundingClientRect().top;
      });
    expect(aboveBottom).toBeLessThan(0);

    // Streaming + activity folding below: every rAF frame holds <= 1px.
    const holdBelow = await sampleFrames(page, anchorSelector, async () => {
      await advanceChatClock(page, 250);
      await waitForFrames(page, 4);
      await advanceChatClock(page, 250);
      await waitForFrames(page, 18);
    });

    expect(holdBelow.frames).toBeGreaterThan(15);
    expect(holdBelow.maxDelta).toBeLessThanOrEqual(1);
    expect(holdBelow.shifts).toEqual([]);

    // Activity folding above: measure every painted frame (after ResizeObserver compensates before paint).
    const holdAbove = await page.evaluate(async (selector) => {
      const target = document.querySelector(selector);
      const body = document.querySelector(".kb-chat-thread");
      if (!target || !body) throw new Error(`Missing target or thread for ${selector}`);
      const baseTop = target.getBoundingClientRect().top;
      let [frames, maxDelta] = [0, 0];
      const shifts: number[] = [];
      const record = () => {
        const dt = Math.abs(target.getBoundingClientRect().top - baseTop);
        frames += 1;
        if (dt > maxDelta) maxDelta = dt;
        if (dt > 1) shifts.push(dt);
      };
      const ro = new ResizeObserver(record);
      ro.observe(body);
      window.__kbChatClock?.advance(250);
      for (let i = 0; i < 24; i++) {
        await new Promise((r) => requestAnimationFrame(r));
      }
      record();
      ro.disconnect();
      return { frames, maxDelta, shifts };
    }, anchorSelector);

    expect(holdAbove.frames).toBeGreaterThan(5);
    expect(holdAbove.maxDelta).toBeLessThanOrEqual(1);
    expect(holdAbove.shifts).toEqual([]);

    // AC-002: finishing answer never pulls reader away; Jump button stays shown.
    await expect(chatJumpButton(page)).toBeVisible();
    const gapAfterFinish = await scroller.evaluate(
      (el) => el.scrollHeight - el.clientHeight - el.scrollTop,
    );
    expect(gapAfterFinish).toBeGreaterThan(10);

    // Resuming via Jump returns to end and hides Jump.
    await chatJumpButton(page).click();
    await expect
      .poll(() => scroller.evaluate((el) => el.scrollHeight - el.clientHeight - el.scrollTop))
      .toBeLessThan(3);
    await expect(chatRoot(page).locator(".kb-chat-jump")).toHaveAttribute("data-shown", "false");
  });
}

test("AC-002: scrolling back down to the end resumes following without pressing Jump", async ({
  page,
}) => {
  await openChatScript(page, "light", "site-chat-script--scroll-hold");
  const scroller = chatScroller(page);
  await scroller.hover();
  await page.mouse.wheel(0, -180);
  await expect(chatJumpButton(page)).toBeVisible();

  // Scroll back down to the end.
  await page.mouse.wheel(0, 400);
  await expect
    .poll(() => scroller.evaluate((el) => el.scrollHeight - el.clientHeight - el.scrollTop))
    .toBeLessThan(3);
  await expect(chatRoot(page).locator(".kb-chat-jump")).toHaveAttribute("data-shown", "false");

  // Following is active again: new streamed content stays pinned at the end.
  await advanceChatClock(page, 250);
  await waitForFrames(page, 6);
  await expect
    .poll(() => scroller.evaluate((el) => el.scrollHeight - el.clientHeight - el.scrollTop))
    .toBeLessThan(3);
});

test("AC-003: sending from further up brings the sent message into view and follows its answer", async ({
  page,
}) => {
  await openChatScript(page, "light", "site-chat-script--scroll-hold");
  const scroller = chatScroller(page);
  await scroller.hover();
  await page.mouse.wheel(0, -320);
  await expect(chatJumpButton(page)).toBeVisible();

  const field = page.getByRole("textbox", { name: "Message" });
  await field.fill("Verify lease timeout follow-up");
  await field.press("Enter");

  const sentTurn = page.locator('.kb-chat-turn[data-role="question"]', {
    hasText: "Verify lease timeout follow-up",
  });
  const replyTurn = page.locator('.kb-chat-turn[data-role="answer"]', {
    hasText: "Confirmed follow-up: Verify lease timeout follow-up",
  });
  await expect(sentTurn).toBeInViewport();
  await expect(replyTurn).toBeInViewport();
  await expect(chatRoot(page).locator(".kb-chat-jump")).toHaveAttribute("data-shown", "false");
  await expect
    .poll(() => scroller.evaluate((el) => el.scrollHeight - el.clientHeight - el.scrollTop))
    .toBeLessThan(3);
});

test("AC-004: loading earlier messages above keeps the line being read within 1px", async ({
  page,
}) => {
  await openChatScript(page, "light", "site-chat-script--scroll-hold");
  const earlierBtn = page.getByRole("button", { name: "Show earlier messages" });
  await earlierBtn.scrollIntoViewIfNeeded();
  await waitForFrames(page, 4);

  const readingLine = page
    .locator(".kb-chat-turn")
    .filter({ hasText: "Summarize the retry limits" })
    .first();
  await expect(readingLine).toBeVisible();
  await readingLine.evaluate((el) => el.setAttribute("data-test-anchor", "true"));

  const report = await sampleFrames(page, '[data-test-anchor="true"]', async () => {
    await earlierBtn.click();
    await expect(
      page.locator(".kb-chat-turn", { hasText: "How were worker leases tracked" }),
    ).toBeAttached();
    await waitForFrames(page, 8);
  });

  expect(report.frames).toBeGreaterThan(4);
  expect(report.maxDelta).toBeLessThanOrEqual(1);
  expect(report.shifts).toEqual([]);
  await expect(chatJumpButton(page)).not.toHaveText(/Jump to new replies/);
});

async function openAnswerProseStory(page: Page, theme: "light" | "dark" = "light") {
  await page.goto(
    `${storybookOrigin}/iframe.html?id=site-chat-answer-prose--default&viewMode=story&globals=theme:${theme}`,
  );
  await expect(chatRoot(page)).toBeVisible();
  await page.waitForFunction((mode) => document.documentElement.dataset.theme === mode, theme);
}

test.describe("host-rendered answer prose", () => {
  test("AC-001: wide and tall code scrolls inside its own block within --kb-chat-most and thread never scrolls sideways at 320px", async ({
    page,
  }) => {
    for (const viewport of [
      { width: 927, height: 802 },
      { width: 320, height: 640 },
    ]) {
      await page.setViewportSize(viewport);
      await openAnswerProseStory(page);
      const preLoc = page.getByTestId("prose-pre");
      await expect(preLoc).toHaveAttribute("tabindex", "0");
      await preLoc.scrollIntoViewIfNeeded();
      await preLoc.focus();
      await expect(preLoc).toBeFocused();
      await page.keyboard.press("PageDown");
      await expect.poll(() => preLoc.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
      const m = await page.evaluate(() => {
        const chat = document.querySelector<HTMLElement>(".kb-chat");
        const scroller = document.querySelector<HTMLElement>(".kb-chat-scroll");
        const pre = document.querySelector<HTMLElement>('[data-testid="prose-pre"]');
        if (!chat || !scroller || !pre) throw new Error("Missing chat, scroller, or pre");
        pre.scrollLeft = 80;
        return {
          chatH: chat.getBoundingClientRect().height,
          threadOverflowX: scroller.scrollWidth - scroller.clientWidth,
          preH: pre.getBoundingClientRect().height,
          overflowX: pre.scrollWidth - pre.clientWidth,
          overflowY: pre.scrollHeight - pre.clientHeight,
          scrollLeft: pre.scrollLeft,
          scrollTop: pre.scrollTop,
        };
      });
      expect(m.threadOverflowX).toBeLessThanOrEqual(1);
      expect(m.overflowX).toBeGreaterThan(0);
      expect(m.overflowY).toBeGreaterThan(0);
      expect(m.scrollLeft).toBeGreaterThan(0);
      expect(m.scrollTop).toBeGreaterThan(0);
      expect(m.preH).toBeLessThanOrEqual(m.chatH * 0.5 + 1);
    }
  });

  test("AC-002: plain answer elements get prose tokens and spacing, non-answers do not, and a single host class overrides", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 927, height: 802 });
    await openAnswerProseStory(page);
    const report = await page.evaluate(() => {
      const pick = (id: string, keys: readonly (keyof CSSStyleDeclaration)[]) => {
        const el = document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
        if (!el) throw new Error(`Missing ${id}`);
        const cs = getComputedStyle(el);
        return Object.fromEntries(keys.map((k) => [k, cs[k]]));
      };
      const turns = [...document.querySelectorAll<HTMLElement>(".kb-chat-turn")].map((t) => [
        t.dataset.role,
        t.classList.contains("kb-chat-prose"),
      ]);
      // Prepend a single-class host rule ahead of all stylesheets to prove zero-specificity :where().
      const early = document.createElement("style");
      early.textContent =
        ".early-host-override { margin-top: 3px; font-size: 19px; font-weight: 400; }";
      document.head.prepend(early);
      const h2 = document.querySelector<HTMLElement>('[data-testid="prose-h2"]');
      if (!h2) throw new Error("Missing prose-h2");
      const h2Base = pick("prose-h2", ["fontSize", "fontWeight", "marginTop"]);
      h2.classList.add("early-host-override");
      const h2Overridden = pick("prose-h2", ["fontSize", "fontWeight", "marginTop"]);
      h2.classList.remove("early-host-override");
      early.remove();
      return {
        turns,
        pFirst: pick("prose-p-first", ["fontSize", "marginTop"]),
        pSecond: pick("prose-p-second", ["marginTop"]),
        headings: [
          pick("prose-h1", ["fontSize", "fontWeight", "marginTop"]),
          h2Base,
          pick("prose-h3", ["fontSize", "fontWeight", "marginTop"]),
          pick("prose-h4", ["fontSize", "fontWeight", "marginTop"]),
        ],
        pAfterH1: pick("prose-p-after-h1", ["marginTop"]),
        ul: pick("prose-ul", ["paddingLeft", "gap", "listStyleType"]),
        ol: pick("prose-ol", ["paddingLeft", "gap", "listStyleType"]),
        pre: pick("prose-pre", [
          "fontSize",
          "lineHeight",
          "paddingTop",
          "paddingLeft",
          "paddingBottom",
          "borderTopWidth",
          "borderRadius",
          "overflowX",
          "overflowY",
        ]),
        inlineCode: pick("prose-inline-code", ["fontSize"]),
        kbInlineCode: pick("prose-kb-code", ["borderTopWidth"]),
        h2Overridden,
        overrideH3: pick("prose-override-h3", ["marginTop", "fontSize"]),
        overrideP: pick("prose-override-p", ["marginTop", "fontSize"]),
        codeBlockPre: (() => {
          const el = document.querySelector<HTMLElement>(".kb-chat-prose .kb-code-pre");
          if (!el) throw new Error("Missing .kb-code-pre inside .kb-chat-prose");
          const cs = getComputedStyle(el);
          return {
            overflowX: cs.overflowX,
            overflowY: cs.overflowY,
            maxHeight: cs.maxHeight,
            borderTopWidth: cs.borderTopWidth,
            paddingLeft: cs.paddingLeft,
          };
        })(),
      };
    });

    expect(report.turns).toEqual([
      ["question", false],
      ["answer", true],
      ["other", false],
    ]);
    expect(report.pFirst).toEqual({ fontSize: "15px", marginTop: "0px" });
    expect(report.pSecond).toEqual({ marginTop: "12px" });
    for (const h of report.headings)
      expect(h).toEqual({ fontSize: "15px", fontWeight: "600", marginTop: "24px" });
    expect(report.pAfterH1).toEqual({ marginTop: "4px" });
    expect(report.ul).toEqual({ paddingLeft: "24px", gap: "8px", listStyleType: "disc" });
    expect(report.ol).toEqual({ paddingLeft: "24px", gap: "8px", listStyleType: "decimal" });
    expect(report.pre).toEqual({
      fontSize: "12px",
      lineHeight: "21px",
      paddingTop: "4px",
      paddingLeft: "12px",
      paddingBottom: "12px",
      borderTopWidth: "1px",
      borderRadius: "8px",
      overflowX: "auto",
      overflowY: "auto",
    });
    expect(report.inlineCode).toEqual({ fontSize: "12px" });
    expect(report.kbInlineCode).toEqual({ borderTopWidth: "1px" });
    expect(report.h2Overridden).toEqual({ fontSize: "19px", fontWeight: "400", marginTop: "3px" });
    expect(report.overrideH3).toEqual({ marginTop: "2px", fontSize: "20px" });
    expect(report.overrideP).toEqual({ marginTop: "2px", fontSize: "18px" });
    expect(report.codeBlockPre).toEqual({
      overflowX: "visible",
      overflowY: "visible",
      maxHeight: "none",
      borderTopWidth: "0px",
      paddingLeft: "0px",
    });
  });

  test("answer prose stays readable and bounded under forced-colors and prefers-reduced-motion", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.emulateMedia({ forcedColors: "active", reducedMotion: "reduce" });
    await openAnswerProseStory(page);
    const state = await page.evaluate(() => {
      const scroller = document.querySelector<HTMLElement>(".kb-chat-scroll");
      const pre = document.querySelector<HTMLElement>('[data-testid="prose-pre"]');
      const h3 = document.querySelector<HTMLElement>('[data-testid="prose-h3"]');
      if (!scroller || !pre || !h3) throw new Error("Missing elements");
      const ps = getComputedStyle(pre);
      return {
        threadOverflowX: scroller.scrollWidth - scroller.clientWidth,
        border: ps.borderTopWidth,
        overflow: ps.overflow,
        transition: ps.transitionDuration,
        h3Weight: getComputedStyle(h3).fontWeight,
      };
    });
    expect(state.threadOverflowX).toBeLessThanOrEqual(1);
    expect(state).toMatchObject({
      border: "1px",
      overflow: "auto",
      transition: "0s",
      h3Weight: "600",
    });
  });
});

test.describe("sent message folding", () => {
  for (const mode of [
    { name: "wide", width: 960, height: 720, story: "site-chat-script--sent-message-fold" },
    { name: "narrow", width: 420, height: 720, story: "site-chat-script--sent-message-fold" },
    { name: "touch", width: 390, height: 720, story: "site-chat-script--sent-message-fold-touch" },
  ] as const) {
    test(`${mode.name}: long sent message folds at 6 lines, opens and closes <= 1px on first line, caps at half chat, and scrolls by keyboard`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: mode.width, height: mode.height });
      await openChatScript(page, "light", mode.story);

      // Short sent message shows no fold button; long answer prose never folds.
      await expect(page.getByTestId("sent-short").locator(".kb-chat-more")).toHaveCount(0);
      await expect(page.getByTestId("answer-long").locator(".kb-chat-more")).toHaveCount(0);

      const longAsk = page.getByTestId("sent-long");
      const said = longAsk.locator(".kb-chat-said");
      const more = longAsk.locator(".kb-chat-more");
      await expect(more).toBeVisible();
      await expect(more).toHaveAttribute("aria-expanded", "false");
      await expect(more).toHaveText(/^Show all \d+ words$/);
      await expect(said).toHaveAttribute("data-clamped", "true");

      // Scroll the long message into view and let WebKit settle before sampling frames.
      await longAsk.scrollIntoViewIfNeeded();
      await waitForFrames(page, 6);

      const foldedHeight = await said.evaluate((el) => el.getBoundingClientRect().height);
      const chatHeight = await chatRoot(page).evaluate((el) => el.getBoundingClientRect().height);
      const firstLineTop = () =>
        said.evaluate((el) => {
          const range = document.createRange();
          const node = el.firstChild;
          if (!node) return el.getBoundingClientRect().top;
          range.setStart(node, 0);
          range.setEnd(node, 1);
          return range.getBoundingClientRect().top;
        });

      const beforeOpenTop = await firstLineTop();
      const openReport = await sampleFrames(
        page,
        '[data-testid="sent-long"] .kb-chat-said',
        async () => {
          await more.click();
          await expect(said).toHaveAttribute("data-clamped", "false");
          await expect(more).toHaveAttribute("aria-expanded", "true");
          await expect(more).toHaveText("Show less");
          await waitForFrames(page, 22);
        },
      );
      // Height grows downward, so check top movement on every frame (width/height change is expected).
      const maxOpenTopShift = openReport.shifts.reduce((m, s) => Math.max(m, s.deltaTop), 0);
      expect(maxOpenTopShift).toBeLessThanOrEqual(1);
      expect(Math.abs((await firstLineTop()) - beforeOpenTop)).toBeLessThanOrEqual(1);

      // Opened height caps at --kb-chat-most (50cqh = half chat) and is keyboard-scrollable.
      const openMetrics = await said.evaluate((el) => ({
        height: el.getBoundingClientRect().height,
        scrollHeight: el.scrollHeight,
        clientHeight: el.clientHeight,
        tabIndex: el.getAttribute("tabindex"),
        role: el.getAttribute("role"),
        ariaLabel: el.getAttribute("aria-label"),
      }));
      expect(openMetrics.height).toBeGreaterThan(foldedHeight);
      expect(openMetrics.height).toBeLessThanOrEqual(chatHeight * 0.5 + 2);
      expect(openMetrics.scrollHeight).toBeGreaterThan(openMetrics.clientHeight);
      expect(openMetrics.tabIndex).toBe("0");
      expect(openMetrics.role).toBe("region");
      expect(openMetrics.ariaLabel).toBe("Your message");

      await said.focus();
      await expect(said).toBeFocused();
      const scrollBefore = await said.evaluate((el) => el.scrollTop);
      await page.keyboard.press("PageDown");
      await expect.poll(() => said.evaluate((el) => el.scrollTop)).toBeGreaterThan(scrollBefore);

      // Closing moves the message's top edge / first line by <= 1px across every frame.
      const beforeCloseTop = await said.evaluate((el) => el.getBoundingClientRect().top);
      const closeReport = await sampleFrames(
        page,
        '[data-testid="sent-long"] .kb-chat-said',
        async () => {
          await more.click();
          await expect(said).toHaveAttribute("data-clamped", "true");
          await expect(more).toHaveAttribute("aria-expanded", "false");
          await waitForFrames(page, 22);
        },
      );
      const maxCloseTopShift = closeReport.shifts.reduce((m, s) => Math.max(m, s.deltaTop), 0);
      expect(maxCloseTopShift).toBeLessThanOrEqual(1);
      const afterClose = await said.evaluate((el) => ({
        top: el.getBoundingClientRect().top,
        scrollTop: el.scrollTop,
      }));
      expect(afterClose.scrollTop).toBe(0);
      expect(Math.abs(afterClose.top - beforeCloseTop)).toBeLessThanOrEqual(1);
    });
  }

  test("prefers-reduced-motion and forced-colors fold instantaneously with intact controls", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 960, height: 720 });
    for (const media of [
      { reducedMotion: "reduce" as const, forcedColors: "none" as const },
      { reducedMotion: "no-preference" as const, forcedColors: "active" as const },
    ]) {
      await page.emulateMedia(media);
      await openChatScript(page, "light", "site-chat-script--sent-message-fold");
      const said = page.getByTestId("sent-long").locator(".kb-chat-said");
      const more = page.getByTestId("sent-long").locator(".kb-chat-more");
      await expect(more).toBeVisible();

      const foldDuration = await said.evaluate((el) =>
        getComputedStyle(el).getPropertyValue("--kb-chat-fold-duration").trim(),
      );
      expect(Number.parseFloat(foldDuration)).toBe(0);

      await more.click();
      await expect(said).toHaveAttribute("data-clamped", "false");
      await expect(more).toHaveText("Show less");
      await more.click();
      await expect(said).toHaveAttribute("data-clamped", "true");
    }
  });
});

test.describe("coverage ruler and evidence marks", () => {
  test("AC-001/AC-002/AC-003/AC-004: renders ruler at oldest finished revision, distinguishes fresh fail from stale pass, and preserves forced-colors geometry", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 960, height: 720 });
    await openChatScript(page, "light", "site-chat-script--coverage-ruler-drift");

    const ruler = page.locator(".kb-chat-ruler").first();
    await expect(ruler).toBeVisible();
    await expect(ruler).toHaveAttribute("aria-hidden", "true");
    await expect(ruler).toHaveAttribute("data-tone", "behind");

    const driftGeometry = await ruler.evaluate((el) => {
      const bar = el.querySelector<HTMLElement>(".kb-chat-ruler-bar")?.getBoundingClientRect();
      const gap = el.querySelector<HTMLElement>(".kb-chat-ruler-gap")?.getBoundingClientRect();
      const idx = el.querySelector<HTMLElement>(".kb-chat-ruler-index")?.getBoundingClientRect();
      return {
        barW: bar?.width ?? 0,
        gapW: gap?.width ?? 0,
        idxW: idx?.width ?? 0,
        gapLeft: gap?.left ?? 0,
        barRight: bar?.right ?? 0,
      };
    });
    expect(driftGeometry.barW).toBeGreaterThan(20);
    expect(driftGeometry.gapW).toBeGreaterThan(20);
    expect(driftGeometry.idxW).toBeGreaterThanOrEqual(2);
    expect(Math.abs(driftGeometry.gapLeft - driftGeometry.barRight)).toBeLessThanOrEqual(2);

    // Failed check on current vs stale pass on earlier revision: distinct marks and words.
    await openChatScript(page, "dark", "site-chat-script--coverage-ruler-failed");
    const marks = page.locator(".kb-chat-checks .kb-chat-mark");
    await expect(marks.nth(0)).toHaveAttribute("data-outcome", "passed");
    await expect(marks.nth(0)).toHaveAttribute("data-freshness", "stale");
    await expect(marks.nth(1)).toHaveAttribute("data-outcome", "failed");
    await expect(marks.nth(1)).toHaveAttribute("data-freshness", "fresh");
    await expect(page.locator(".kb-chat-checks")).toContainText("Stale, passed on r12");
    await expect(page.locator(".kb-chat-checks")).toContainText("Failed on r13");

    // AC-004: forced-colors preserves bar, hatched gap, and index geometry.
    await page.emulateMedia({ forcedColors: "active" });
    await openChatScript(page, "light", "site-chat-script--coverage-ruler-drift");
    const forced = await page
      .locator(".kb-chat-ruler")
      .first()
      .evaluate((el) => {
        const bar = el.querySelector<HTMLElement>(".kb-chat-ruler-bar");
        const gap = el.querySelector<HTMLElement>(".kb-chat-ruler-gap");
        const idx = el.querySelector<HTMLElement>(".kb-chat-ruler-index");
        return {
          barBg: bar ? getComputedStyle(bar).backgroundColor : "",
          gapBg: gap ? getComputedStyle(gap).backgroundImage : "",
          idxBg: idx ? getComputedStyle(idx).backgroundColor : "",
        };
      });
    expect(forced.barBg).not.toBe("rgba(0, 0, 0, 0)");
    expect(forced.gapBg).toContain("repeating-linear-gradient");
    expect(forced.idxBg).not.toBe("rgba(0, 0, 0, 0)");
  });

  test("AC-005: with >4 revisions labels never overlap in wide or narrow layouts and current is always readable", async ({
    page,
  }) => {
    for (const width of [960, 380] as const) {
      await page.setViewportSize({ width, height: 720 });
      await openChatScript(page, "light", "site-chat-script--coverage-ruler-many");
      await waitForFrames(page, 4);

      const labelBoxes = await page
        .locator('.kb-chat-ruler-label:not([data-hidden="true"])')
        .evaluateAll((els) =>
          els.map((el) => {
            const rect = el.getBoundingClientRect();
            return {
              text: el.querySelector(".kb-chat-id")?.textContent ?? "",
              now: el.getAttribute("data-now") === "true",
              left: rect.left,
              right: rect.right,
            };
          }),
        );
      expect(labelBoxes.length).toBeGreaterThanOrEqual(1);
      expect(labelBoxes.length).toBeLessThanOrEqual(2);
      expect(labelBoxes.some((b) => b.now && b.text === "r15")).toBe(true);
      if (labelBoxes.length === 2) {
        expect(labelBoxes[0]?.right ?? 0).toBeLessThanOrEqual((labelBoxes[1]?.left ?? 0) + 1);
      }
    }
  });
});

const SIXTY_LINE_DRAFT = Array.from(
  { length: 60 },
  (_, i) => `Draft line ${i + 1}: keep worker timeouts bounded.`,
).join("\n");

test.describe("composer grow, expand, and editor keys", () => {
  for (const mode of [
    { name: "wide", width: 960, height: 720, textZoom: 1 },
    { name: "narrow", width: 420, height: 720, textZoom: 1 },
    { name: "320px wide", width: 320, height: 640, textZoom: 1 },
    { name: "200% text zoom (wide)", width: 960, height: 720, textZoom: 2 },
    { name: "200% text zoom (narrow)", width: 420, height: 720, textZoom: 2 },
  ] as const) {
    test(`AC-002 (${mode.name}): 60-line draft caps at --kb-chat-most while Send and latest turn stay visible`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: mode.width, height: mode.height });
      await openChatScript(page, "light", "site-chat-script--scroll-hold");
      if (mode.textZoom !== 1) {
        await page.evaluate((z) => {
          document.documentElement.style.fontSize = `${z * 100}%`;
        }, mode.textZoom);
        await waitForFrames(page, 4);
      }

      const field = page.getByRole("textbox", { name: "Message" });
      await field.fill(SIXTY_LINE_DRAFT);
      await waitForFrames(page, 4);

      const measure = () =>
        page.evaluate(() => {
          const chat = document.querySelector<HTMLElement>(".kb-chat");
          const scroller = document.querySelector<HTMLElement>(".kb-chat-scroll");
          const dock = document.querySelector<HTMLElement>(".kb-chat-dock");
          const well = document.querySelector<HTMLElement>(".kb-chat-well");
          const ta = document.querySelector<HTMLTextAreaElement>(".kb-chat-well textarea");
          const send = document.querySelector<HTMLElement>(".kb-chat-send button");
          const turns = document.querySelectorAll<HTMLElement>(".kb-chat-turn");
          const latest = turns[turns.length - 1];
          if (!chat || !scroller || !dock || !well || !ta || !send || !latest)
            throw new Error("Missing chat composer elements");
          const [cr, sr, wr, tr, sendR, lr] = [
            chat.getBoundingClientRect(),
            scroller.getBoundingClientRect(),
            well.getBoundingClientRect(),
            ta.getBoundingClientRect(),
            send.getBoundingClientRect(),
            latest.getBoundingClientRect(),
          ];
          return {
            chatH: cr.height,
            chatOverflowX: chat.scrollWidth - chat.clientWidth,
            dockOverflowX: dock.scrollWidth - dock.clientWidth,
            wellH: wr.height,
            taH: tr.height,
            taScrollH: ta.scrollHeight,
            taClientH: ta.clientHeight,
            rootFontSize: Number.parseFloat(getComputedStyle(document.documentElement).fontSize),
            sendVisible:
              sendR.width > 0 &&
              sendR.height > 0 &&
              sendR.left >= cr.left - 1 &&
              sendR.right <= cr.right + 1 &&
              sendR.top >= cr.top - 1 &&
              sendR.bottom <= cr.bottom + 1,
            latestVisible: lr.bottom > sr.top + 1 && lr.top < sr.bottom - 1,
          };
        });

      // Collapsed: field caps at min(10rem, 30cqh), scrolls, well <= 50cqh, Send + latest turn visible.
      const collapsed = await measure();
      expect(collapsed.chatOverflowX).toBeLessThanOrEqual(1);
      expect(collapsed.dockOverflowX).toBeLessThanOrEqual(1);
      expect(collapsed.taH).toBeLessThanOrEqual(
        Math.min(10 * collapsed.rootFontSize, collapsed.chatH * 0.3) + 2,
      );
      expect(collapsed.taScrollH).toBeGreaterThan(collapsed.taClientH);
      expect(collapsed.wellH).toBeLessThanOrEqual(collapsed.chatH * 0.5 + 2);
      expect(collapsed.sendVisible).toBe(true);
      expect(collapsed.latestVisible).toBe(true);

      // Expanded: well is --kb-chat-most (50cqh), Send + latest turn still visible.
      const expandBtn = page.getByRole("button", { name: "Expand message" });
      await expect(expandBtn).toBeVisible();
      await expandBtn.click();
      await expect(page.locator(".kb-chat-dock")).toHaveAttribute("data-tall", "true");
      await waitForFrames(page, 4);

      const expanded = await measure();
      expect(expanded.chatOverflowX).toBeLessThanOrEqual(1);
      expect(expanded.dockOverflowX).toBeLessThanOrEqual(1);
      expect(Math.abs(expanded.wellH - expanded.chatH * 0.5)).toBeLessThanOrEqual(2);
      expect(expanded.sendVisible).toBe(true);
      expect(expanded.latestVisible).toBe(true);
    });
  }

  test("AC-003: expanding and shrinking with Escape keep the same textarea node, text, cursor, undo history, focus, and cursor in view", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 960, height: 720 });
    await openChatScript(page, "light", "site-chat-script--scroll-hold");

    const field = page.getByRole("textbox", { name: "Message" });
    await expect(page.getByRole("button", { name: "Expand message" })).toHaveCount(0);

    // Record exact DOM node reference on window so we can prove identity across expand/shrink.
    await field.evaluate((el) => {
      (window as unknown as { __kbComposerField?: Element | undefined }).__kbComposerField = el;
    });

    // Type a 60-line draft with a final typed edit so native undo history exists.
    await field.fill(SIXTY_LINE_DRAFT);
    await field.focus();
    await field.evaluate((el: HTMLTextAreaElement) => {
      el.setSelectionRange(el.value.length, el.value.length);
    });
    await page.keyboard.type(" tail");
    await waitForFrames(page, 3);

    const expandBtn = page.getByRole("button", { name: "Expand message" });
    await expect(expandBtn).toBeVisible();
    const expectedText = `${SIXTY_LINE_DRAFT} tail`;
    const expectedCaret = expectedText.length;

    const readFieldState = () =>
      field.evaluate((el: HTMLTextAreaElement) => {
        const well = el.closest(".kb-chat-well");
        const chat = el.closest(".kb-chat");
        const lh = Number.parseFloat(getComputedStyle(el).lineHeight) || 24;
        return {
          sameNode:
            el ===
            (window as unknown as { __kbComposerField?: Element | undefined }).__kbComposerField,
          focused: document.activeElement === el,
          value: el.value,
          caret: el.selectionStart,
          caretInView: el.scrollTop + el.clientHeight >= el.scrollHeight - lh * 1.5,
          wellH: well?.getBoundingClientRect().height ?? 0,
          chatH: chat?.getBoundingClientRect().height ?? 0,
        };
      });

    // Expand via button: well becomes 50cqh, same node, focus returns to field, cursor in view.
    await expandBtn.click();
    await expect(page.locator(".kb-chat-dock")).toHaveAttribute("data-tall", "true");
    await waitForFrames(page, 3);

    const afterExpand = await readFieldState();
    expect(afterExpand.sameNode).toBe(true);
    expect(afterExpand.focused).toBe(true);
    expect(afterExpand.value).toBe(expectedText);
    expect(afterExpand.caret).toBe(expectedCaret);
    expect(afterExpand.caretInView).toBe(true);
    expect(Math.abs(afterExpand.wellH - afterExpand.chatH * 0.5)).toBeLessThanOrEqual(2);

    // Expanded Return adds a newline instead of sending; scroll top to 0 then shrink with Escape.
    await page.keyboard.press("Enter");
    await page.keyboard.type("extra");
    const editedText = `${expectedText}\nextra`;
    await expect(field).toHaveValue(editedText);

    // Scroll textarea away from cursor before shrinking with Escape to prove cursor returns to view.
    await field.evaluate((el: HTMLTextAreaElement) => {
      el.scrollTop = 0;
    });
    await page.keyboard.press("Escape");
    await expect(page.locator(".kb-chat-dock")).toHaveAttribute("data-tall", "false");
    await waitForFrames(page, 3);

    const afterShrink = await readFieldState();
    expect(afterShrink.sameNode).toBe(true);
    expect(afterShrink.focused).toBe(true);
    expect(afterShrink.value).toBe(editedText);
    expect(afterShrink.caret).toBe(editedText.length);
    expect(afterShrink.caretInView).toBe(true);

    // Native undo history survived expand + Escape shrink.
    const undoKey = process.platform === "darwin" ? "Meta+z" : "Control+z";
    await page.keyboard.press(undoKey);
    await expect.poll(() => field.inputValue()).not.toBe(editedText);

    await page.evaluate(() => {
      delete (window as unknown as { __kbComposerField?: Element | undefined }).__kbComposerField;
    });
  });
});

test.describe("folded change diff in review card", () => {
  test("AC-002/AC-004: opened change caps at --kb-chat-most, scrolls sideways in its region, keeps buttons reachable, and sits beside checks >= 41rem or above narrower", async ({
    page,
  }) => {
    // Wide (>= 41rem thread area): change sits beside checks.
    await page.setViewportSize({ width: 960, height: 720 });
    await openChatScript(page, "light", "site-chat-script--review-change");
    await waitForFrames(page, 4);

    const diff = page.getByRole("region", { name: "Proposed change" });
    const toggle = page.getByRole("button", { name: "Show all 26 lines" });
    await expect(page.locator(".kb-chat-line")).toHaveCount(12);
    await expect(toggle).toBeVisible();

    await toggle.click();
    await expect(page.locator(".kb-chat-line")).toHaveCount(26);
    await expect(page.getByRole("button", { name: "Show first 12 lines" })).toBeVisible();
    await waitForFrames(page, 3);

    const wide = await page.evaluate(() => {
      const chat = document.querySelector<HTMLElement>(".kb-chat");
      const scroller = document.querySelector<HTMLElement>(".kb-chat-scroll");
      const card = document.querySelector<HTMLElement>(".kb-chat-review");
      const change = document.querySelector<HTMLElement>(".kb-chat-change");
      const diffEl = document.querySelector<HTMLElement>(".kb-chat-diff");
      const checks = document.querySelector<HTMLElement>(".kb-chat-evidence");
      const apply = [
        ...document.querySelectorAll<HTMLButtonElement>(".kb-chat-actions button"),
      ].find((b) => b.textContent?.trim() === "Apply");
      if (!chat || !scroller || !card || !change || !diffEl || !checks || !apply)
        throw new Error("Missing review change elements");
      diffEl.scrollLeft = 80;
      const [cr, cardR, chR, dR, evR, aR] = [
        chat.getBoundingClientRect(),
        card.getBoundingClientRect(),
        change.getBoundingClientRect(),
        diffEl.getBoundingClientRect(),
        checks.getBoundingClientRect(),
        apply.getBoundingClientRect(),
      ];
      const lines = diffEl.querySelectorAll<HTMLElement>(".kb-chat-line");
      const nonEmptyLineH = lines[0]?.getBoundingClientRect().height ?? 0;
      const blankLineH = lines[5]?.getBoundingClientRect().height ?? 0;
      return {
        chatH: cr.height,
        threadOverflowX: scroller.scrollWidth - scroller.clientWidth,
        diffH: dR.height,
        nonEmptyLineH,
        blankLineH,
        diffOverflowY: diffEl.scrollHeight - diffEl.clientHeight,
        diffOverflowX: diffEl.scrollWidth - diffEl.clientWidth,
        diffScrollLeft: diffEl.scrollLeft,
        changeRight: chR.right,
        checksLeft: evR.left,
        changeTop: chR.top,
        checksBottom: evR.bottom,
        applyInsideCard:
          aR.width > 0 &&
          aR.height > 0 &&
          aR.left >= cardR.left - 1 &&
          aR.right <= cardR.right + 1 &&
          aR.bottom <= cardR.bottom + 1,
      };
    });

    expect(wide.threadOverflowX).toBeLessThanOrEqual(1);
    expect(wide.diffH).toBeLessThanOrEqual(wide.chatH * 0.5 + 2);
    expect(wide.blankLineH).toBeGreaterThan(0);
    expect(Math.abs(wide.blankLineH - wide.nonEmptyLineH)).toBeLessThanOrEqual(1);
    expect(wide.diffOverflowY).toBeGreaterThan(0);
    expect(wide.diffOverflowX).toBeGreaterThan(0);
    expect(wide.diffScrollLeft).toBeGreaterThan(0);
    expect(wide.applyInsideCard).toBe(true);
    // AC-004 wide: change sits left of checks.
    expect(wide.changeRight).toBeLessThanOrEqual(wide.checksLeft + 1);
    expect(wide.changeTop).toBeLessThan(wide.checksBottom);

    // Narrow (< 41rem thread area): change sits above checks.
    await page.setViewportSize({ width: 520, height: 720 });
    await waitForFrames(page, 4);

    const narrow = await page.evaluate(() => {
      const chat = document.querySelector<HTMLElement>(".kb-chat");
      const scroller = document.querySelector<HTMLElement>(".kb-chat-scroll");
      const change = document.querySelector<HTMLElement>(".kb-chat-change");
      const diffEl = document.querySelector<HTMLElement>(".kb-chat-diff");
      const checks = document.querySelector<HTMLElement>(".kb-chat-evidence");
      if (!chat || !scroller || !change || !diffEl || !checks)
        throw new Error("Missing narrow review change elements");
      const [cr, chR, dR, evR] = [
        chat.getBoundingClientRect(),
        change.getBoundingClientRect(),
        diffEl.getBoundingClientRect(),
        checks.getBoundingClientRect(),
      ];
      return {
        chatH: cr.height,
        threadOverflowX: scroller.scrollWidth - scroller.clientWidth,
        diffH: dR.height,
        changeBottom: chR.bottom,
        checksTop: evR.top,
      };
    });

    expect(narrow.threadOverflowX).toBeLessThanOrEqual(1);
    expect(narrow.diffH).toBeLessThanOrEqual(narrow.chatH * 0.5 + 2);
    expect(narrow.changeBottom).toBeLessThanOrEqual(narrow.checksTop + 1);

    // Review button remains reachable and actionable without leaving the card.
    await expect(diff).toBeVisible();
    await page.getByRole("button", { name: "Apply" }).click();
    await expect(page.locator(".kb-chat-receipt")).toHaveText(/Applied/);
  });
});

test.describe("long answer first-line stop", () => {
  for (const mode of [
    { name: "wide", width: 960, height: 560 },
    { name: "narrow", width: 420, height: 560 },
  ] as const) {
    test(`AC-001/AC-002 (${mode.name}): long streaming answer stops with first line and short question visible, holds while streaming, and Jump resumes without re-stopping`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: mode.width, height: mode.height });
      await openChatScript(page, "light", "site-chat-script--long-answer-stop");
      const scroller = chatScroller(page);
      const jumpWrap = chatRoot(page).locator(".kb-chat-jump");

      // Short streaming answer (2 paragraphs) fits the view and keeps following.
      await advanceChatClock(page, 250);
      await waitForFrames(page, 4);
      await expect
        .poll(() => scroller.evaluate((el) => el.scrollHeight - el.clientHeight - el.scrollTop))
        .toBeLessThan(3);
      await expect(jumpWrap).toHaveAttribute("data-shown", "false");

      // Growing past viewport height stops with the short question and first line visible.
      await advanceChatClock(page, 250);
      await waitForFrames(page, 4);
      await expect(jumpWrap).toHaveAttribute("data-shown", "true");

      const stopped = await scroller.evaluate((box) => {
        const br = box.getBoundingClientRect();
        const q = box.querySelector<HTMLElement>('[data-testid="long-q"]');
        const a = box.querySelector<HTMLElement>('[data-testid="long-a"]');
        const firstP = a?.querySelector<HTMLElement>("p");
        if (!q || !a || !firstP) throw new Error("Missing long-q/long-a");
        const [qr, ar, pr] = [
          q.getBoundingClientRect(),
          a.getBoundingClientRect(),
          firstP.getBoundingClientRect(),
        ];
        return {
          viewH: br.height,
          qH: qr.height,
          aH: ar.height,
          qTop: qr.top - br.top,
          qBottom: qr.bottom - br.top,
          firstTop: pr.top - br.top,
          firstBottom: pr.bottom - br.top,
          gapToEnd: box.scrollHeight - box.clientHeight - box.scrollTop,
        };
      });
      expect(stopped.aH).toBeGreaterThan(stopped.viewH);
      expect(stopped.qH).toBeLessThan(stopped.viewH * 0.4);
      expect(stopped.qTop).toBeGreaterThanOrEqual(-1);
      expect(stopped.qBottom).toBeLessThan(stopped.viewH * 0.5);
      expect(stopped.firstTop).toBeGreaterThanOrEqual(0);
      expect(stopped.firstBottom).toBeLessThan(stopped.viewH * 0.6);
      expect(stopped.gapToEnd).toBeGreaterThan(80);

      // More paragraphs streaming into the same answer hold the first line within 1px.
      const holdReport = await sampleFrames(page, '[data-testid="long-a"] p', async () => {
        await advanceChatClock(page, 250);
        await expect(page.locator('[data-testid="long-a"] p')).toHaveCount(16);
        await waitForFrames(page, 8);
      });
      expect(holdReport.frames).toBeGreaterThan(4);
      expect(holdReport.maxDelta).toBeLessThanOrEqual(1);
      expect(holdReport.shifts).toEqual([]);
      await expect(jumpWrap).toHaveAttribute("data-shown", "true");

      // AC-002: Jump goes to the end and hides Jump.
      await chatJumpButton(page).click();
      await expect
        .poll(() => scroller.evaluate((el) => el.scrollHeight - el.clientHeight - el.scrollTop))
        .toBeLessThan(3);
      await expect(jumpWrap).toHaveAttribute("data-shown", "false");

      // Further streaming on the same answer does not stop the reader a second time.
      await advanceChatClock(page, 250);
      await expect(page.locator('[data-testid="long-a"] p')).toHaveCount(20);
      await waitForFrames(page, 4);
      await expect
        .poll(() => scroller.evaluate((el) => el.scrollHeight - el.clientHeight - el.scrollTop))
        .toBeLessThan(3);
      await expect(jumpWrap).toHaveAttribute("data-shown", "false");
    });
  }

  test("AC-001 (narrow): a tall question (>= 40% of view) does not stay pinned; scroll stops at the answer's first line", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 420, height: 560 });
    await openChatScript(page, "light", "site-chat-script--long-answer-stop-tall-question");
    const scroller = chatScroller(page);
    const jumpWrap = chatRoot(page).locator(".kb-chat-jump");

    await advanceChatClock(page, 250);
    await advanceChatClock(page, 250);
    await waitForFrames(page, 4);
    await expect(jumpWrap).toHaveAttribute("data-shown", "true");

    const metrics = await scroller.evaluate((box) => {
      const br = box.getBoundingClientRect();
      const q = box.querySelector<HTMLElement>('[data-testid="long-q"]');
      const a = box.querySelector<HTMLElement>('[data-testid="long-a"]');
      const firstP = a?.querySelector<HTMLElement>("p");
      if (!q || !a || !firstP) throw new Error("Missing long-q/long-a");
      const [qr, ar, pr] = [
        q.getBoundingClientRect(),
        a.getBoundingClientRect(),
        firstP.getBoundingClientRect(),
      ];
      return {
        viewH: br.height,
        qH: qr.height,
        aH: ar.height,
        qTop: qr.top - br.top,
        firstTop: pr.top - br.top,
        gapToEnd: box.scrollHeight - box.clientHeight - box.scrollTop,
      };
    });
    expect(metrics.qH).toBeGreaterThanOrEqual(metrics.viewH * 0.4);
    expect(metrics.aH).toBeGreaterThan(metrics.viewH);
    expect(metrics.qTop).toBeLessThan(0);
    expect(metrics.firstTop).toBeGreaterThanOrEqual(0);
    expect(metrics.firstTop).toBeLessThanOrEqual(24);
    expect(metrics.gapToEnd).toBeGreaterThan(80);
  });
});

test.describe("calm thread motion", () => {
  test("AC-002: restored history and earlier pages appear without arrival motion while live turns animate", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 960, height: 640 });
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await openChatScript(page, "light", "site-chat-script--history-restore");

    // Restored history after loading must not get arrival animation.
    await advanceChatClock(page, 250);
    await expect(page.locator(".kb-chat-turn[data-role]")).toHaveCount(4);
    const restoredState = await page.locator(".kb-chat-turn[data-role]").evaluateAll((els) =>
      els.map((el) => ({
        arriving: el.getAttribute("data-arriving"),
        animation: getComputedStyle(el).animationName,
      })),
    );
    expect(restoredState.every((r) => r.arriving === null && r.animation === "none")).toBe(true);

    // Earlier page prepended above must not get arrival animation.
    await page.getByRole("button", { name: "Show earlier messages" }).click();
    await expect(page.locator(".kb-chat-turn[data-role]")).toHaveCount(6);
    const earlierState = await page.locator(".kb-chat-turn[data-role]").evaluateAll((els) =>
      els.map((el) => ({
        arriving: el.getAttribute("data-arriving"),
        animation: getComputedStyle(el).animationName,
      })),
    );
    expect(earlierState.every((r) => r.arriving === null && r.animation === "none")).toBe(true);

    // Live turn appended at end animates with kb-chat-turn-in while prior turns remain still.
    await advanceChatClock(page, 250);
    await expect(page.locator(".kb-chat-turn[data-role]")).toHaveCount(7);
    const liveState = await page.locator(".kb-chat-turn[data-role]").evaluateAll((els) =>
      els.map((el) => ({
        arriving: el.getAttribute("data-arriving"),
        animation: getComputedStyle(el).animationName,
      })),
    );
    expect(liveState.slice(0, 6).every((r) => r.arriving === null && r.animation === "none")).toBe(
      true,
    );
    expect(liveState[6]).toEqual({ arriving: "true", animation: "kb-chat-turn-in" });
  });

  test("AC-003: under reduced motion and forced colors nothing travels and the running step's words stay visible", async ({
    page,
  }) => {
    for (const media of [
      { reducedMotion: "reduce" as const, forcedColors: "none" as const },
      { reducedMotion: "no-preference" as const, forcedColors: "active" as const },
    ]) {
      await page.setViewportSize({ width: 960, height: 640 });
      await page.emulateMedia(media);
      await openChatScript(page, "light", "site-chat-script--scroll-hold");

      const running = await page.evaluate(() => {
        const now = document.querySelector<HTMLElement>(".kb-chat-now");
        const fold = document.querySelector<HTMLElement>(".kb-chat-fold");
        const root = document.documentElement;
        if (!now || !fold) throw new Error("Missing .kb-chat-now or .kb-chat-fold");
        const rootStyle = getComputedStyle(root);
        const nowStyle = getComputedStyle(now);
        const rect = now.getBoundingClientRect();
        return {
          turnTravel: Number.parseFloat(rootStyle.getPropertyValue("--kb-chat-turn-travel")),
          returnTravel: Number.parseFloat(rootStyle.getPropertyValue("--kb-chat-return-travel")),
          jumpTravel: Number.parseFloat(rootStyle.getPropertyValue("--kb-chat-jump-travel")),
          foldDuration: Number.parseFloat(rootStyle.getPropertyValue("--kb-chat-fold-duration")),
          nowText: now.textContent?.trim() ?? "",
          nowAnimation: nowStyle.animationName,
          nowColor: nowStyle.color,
          nowWidth: rect.width,
          nowHeight: rect.height,
        };
      });
      expect(running.turnTravel).toBe(0);
      expect(running.returnTravel).toBe(0);
      expect(running.jumpTravel).toBe(0);
      expect(running.foldDuration).toBe(0);
      expect(running.nowText.length).toBeGreaterThan(0);
      expect(running.nowAnimation).toBe("none");
      expect(running.nowColor).not.toBe("rgba(0, 0, 0, 0)");
      expect(running.nowWidth).toBeGreaterThan(0);
      expect(running.nowHeight).toBeGreaterThan(0);

      // Return header also appears with 0px travel and <= 100ms fade under reduced motion / forced colors.
      await openChatScript(page, "light", "site-chat-script--default");
      await advanceChatClock(page, 1000);
      await expect(chatReturnHeader(page)).toBeVisible();
      const headerMotion = await chatReturnHeader(page).evaluate((el) => {
        const cs = getComputedStyle(el);
        const raw = cs.animationDuration.trim();
        const durationMs = raw.endsWith("ms")
          ? Number.parseFloat(raw)
          : Number.parseFloat(raw) * 1000;
        return {
          animationName: cs.animationName,
          durationMs,
          returnTravel: Number.parseFloat(cs.getPropertyValue("--kb-chat-return-travel")),
        };
      });
      expect(headerMotion.animationName).toBe("kb-chat-return-in");
      expect(headerMotion.durationMs).toBeLessThanOrEqual(100);
      expect(headerMotion.returnTravel).toBe(0);
    }
  });
});

test.describe("drift motion sequence (KBW-051)", () => {
  test("AC-002: through drift and recheck the card height changes <= 1px in any frame and no button crosses another", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 960, height: 720 });
    await openChatScript(page, "light", "site-chat-script--drift-motion");
    await waitForFrames(page, 4);

    const report = await page.evaluate(async () => {
      const card = document.querySelector<HTMLElement>(".kb-chat-review");
      const btn = (label: string) =>
        [...document.querySelectorAll<HTMLButtonElement>(".kb-chat-script-bar button")].find(
          (b) => b.textContent?.trim() === label,
        );
      if (!card) throw new Error("Missing .kb-chat-review");
      const baseHeight = card.getBoundingClientRect().height;
      let maxHeightDelta = 0;
      let crossed = 0;
      let frames = 0;

      const sample = () => {
        frames += 1;
        const dh = Math.abs(card.getBoundingClientRect().height - baseHeight);
        if (dh > maxHeightDelta) maxHeightDelta = dh;

        const items = [...card.querySelectorAll<HTMLElement>(".kb-chat-actions [data-regroup]")];
        const visible = items
          .map((el) => ({
            id: el.dataset.regroup ?? "",
            rect: el.getBoundingClientRect(),
            opacity: Number.parseFloat(getComputedStyle(el).opacity),
          }))
          .filter((item) => item.opacity > 0.05);

        for (let i = 1; i < visible.length; i++) {
          if ((visible[i - 1]?.rect.left ?? 0) >= (visible[i]?.rect.left ?? 0)) crossed += 1;
        }
        const reject = items.find((el) => el.dataset.regroup === "reject")?.getBoundingClientRect();
        const approve = items
          .find((el) => el.dataset.regroup === "approve")
          ?.getBoundingClientRect();
        if (reject && approve && reject.right > approve.left + 1) crossed += 1;
      };

      const runFrames = async (count: number) => {
        for (let i = 0; i < count; i++) {
          await new Promise((r) => requestAnimationFrame(r));
          sample();
        }
      };

      btn("Drift")?.click();
      await runFrames(45);
      btn("Start recheck")?.click();
      await runFrames(30);
      btn("Finish recheck")?.click();
      await runFrames(45);

      return { frames, maxHeightDelta, crossed };
    });

    expect(report.frames).toBeGreaterThan(80);
    expect(report.maxHeightDelta).toBeLessThanOrEqual(1);
    expect(report.crossed).toBe(0);
  });

  test("AC-003: drift reversed halfway continues from where things are with no jump over 2px", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 960, height: 720 });
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await openChatScript(page, "light", "site-chat-script--drift-motion");
    await waitForFrames(page, 4);

    const result = await page.evaluate(async () => {
      const card = document.querySelector<HTMLElement>(".kb-chat-review");
      const btn = (label: string) =>
        [...document.querySelectorAll<HTMLButtonElement>(".kb-chat-script-bar button")].find(
          (b) => b.textContent?.trim() === label,
        );
      if (!card) throw new Error("Missing .kb-chat-review");
      const applyWrap = () =>
        card.querySelector<HTMLElement>('.kb-chat-actions [data-regroup="approve"]');
      const indexEl = () => card.querySelector<HTMLElement>(".kb-chat-ruler-index");

      const startApplyLeft = applyWrap()?.getBoundingClientRect().left ?? 0;
      const startIndexLeft = indexEl()?.getBoundingClientRect().left ?? 0;

      btn("Drift")?.click();
      // Sample every frame until Apply is genuinely mid-flight, then reverse.
      let prevApplyLeft = startApplyLeft;
      let midApplyLeft = startApplyLeft;
      let midIndexLeft = startIndexLeft;
      for (let i = 0; i < 40; i++) {
        await new Promise((r) => requestAnimationFrame(r));
        prevApplyLeft = midApplyLeft;
        midApplyLeft = applyWrap()?.getBoundingClientRect().left ?? startApplyLeft;
        midIndexLeft = indexEl()?.getBoundingClientRect().left ?? startIndexLeft;
        if (Math.abs(midApplyLeft - startApplyLeft) > 20) break;
      }
      const prevStep = midApplyLeft - prevApplyLeft;

      btn("Revert")?.click();
      await new Promise((r) => requestAnimationFrame(r));
      const atRevertApplyLeft = applyWrap()?.getBoundingClientRect().left ?? 0;
      await new Promise((r) => requestAnimationFrame(r));
      const afterRevertApplyLeft = applyWrap()?.getBoundingClientRect().left ?? 0;

      // Wait for return animation to finish.
      for (let i = 0; i < 45; i++) await new Promise((r) => requestAnimationFrame(r));
      const endApplyLeft = applyWrap()?.getBoundingClientRect().left ?? 0;

      // Expected bounds at reversal: either held at midApplyLeft or one normal step further along drift.
      const minExpected = Math.min(midApplyLeft, midApplyLeft + prevStep) - 2;
      const maxExpected = Math.max(midApplyLeft, midApplyLeft + prevStep) + 2;
      const jumpOutsideTrajectory =
        atRevertApplyLeft < minExpected
          ? minExpected - atRevertApplyLeft
          : atRevertApplyLeft > maxExpected
            ? atRevertApplyLeft - maxExpected
            : 0;

      return {
        movedBeforeRevert: Math.abs(midApplyLeft - startApplyLeft),
        jumpOutsideTrajectory,
        postRevertJump: Math.abs(afterRevertApplyLeft - atRevertApplyLeft),
        stillMidFlightAtRevert: Math.abs(atRevertApplyLeft - startApplyLeft),
        indexMovedBeforeRevert: Math.abs(midIndexLeft - startIndexLeft),
        endDelta: Math.abs(endApplyLeft - startApplyLeft),
      };
    });

    expect(result.movedBeforeRevert).toBeGreaterThan(20);
    expect(result.jumpOutsideTrajectory).toBeLessThanOrEqual(2);
    expect(result.postRevertJump).toBeLessThanOrEqual(2);
    expect(result.stillMidFlightAtRevert).toBeGreaterThan(20);
    expect(result.indexMovedBeforeRevert).toBeGreaterThan(2);
    expect(result.endDelta).toBeLessThanOrEqual(1);
  });

  test("AC-004: under reduced motion only opacity animates, and final words and button order match", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 960, height: 720 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openChatScript(page, "light", "site-chat-script--drift-motion");
    await waitForFrames(page, 4);

    const check = await page.evaluate(async () => {
      const card = document.querySelector<HTMLElement>(".kb-chat-review");
      const driftBtn = [
        ...document.querySelectorAll<HTMLButtonElement>(".kb-chat-script-bar button"),
      ].find((b) => b.textContent?.trim() === "Drift");
      if (!card || !driftBtn) throw new Error("Missing card or Drift button");

      driftBtn.click();
      await new Promise((r) => requestAnimationFrame(r));

      const nonOpacityProps: string[] = [];
      for (const anim of card.getAnimations({ subtree: true })) {
        if ("transitionProperty" in anim) {
          const prop = (anim as CSSTransition).transitionProperty;
          if (prop !== "opacity" && prop !== "visibility") nonOpacityProps.push(prop);
        } else if (anim.effect instanceof KeyframeEffect) {
          for (const kf of anim.effect.getKeyframes()) {
            for (const key of Object.keys(kf)) {
              if (
                key !== "opacity" &&
                key !== "offset" &&
                key !== "computedOffset" &&
                key !== "easing" &&
                key !== "composite"
              ) {
                nonOpacityProps.push(key);
              }
            }
          }
        }
      }

      for (let i = 0; i < 15; i++) await new Promise((r) => requestAnimationFrame(r));

      const shownTexts = [
        ...card.querySelectorAll<HTMLElement>('.kb-chat-swap > span[data-shown="true"]'),
      ].map((s) => s.textContent?.trim());
      const buttons = [...card.querySelectorAll<HTMLButtonElement>(".kb-chat-actions button")].map(
        (b) => b.textContent?.trim(),
      );

      return { nonOpacityProps, shownTexts, buttons };
    });

    expect(check.nonOpacityProps).toEqual([]);
    expect(check.shownTexts).toContain("Checks passed on revision r12.");
    expect(check.shownTexts).toContain("You’re looking at r13.");
    expect(check.shownTexts).toContain("Apply is off: nothing has checked revision r13.");
    expect(check.buttons).toEqual(["Reject", "Apply", "Recheck", "Compare"]);
  });

  test("just above 41rem breakpoint, drifted actions wrap inside the card without clipping and resize refreshes regroup origins", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 960, height: 720 });
    await openChatScript(page, "light", "site-chat-script--drift-motion");
    await waitForFrames(page, 4);

    // Resize to just above 41rem (~656px card width) before drifting.
    await page.setViewportSize({ width: 720, height: 720 });
    await waitForFrames(page, 6);

    const beforeRight = await page
      .locator('.kb-chat-actions [data-regroup="approve"]')
      .evaluate((el) => el.getBoundingClientRect().right);

    await page.locator(".kb-chat-script-bar").getByRole("button", { name: "Drift" }).click();
    await waitForFrames(page, 2);

    const firstFrame = await page.evaluate(() => {
      const card = document.querySelector<HTMLElement>(".kb-chat-review");
      const apply = document.querySelector<HTMLElement>(
        '.kb-chat-actions [data-regroup="approve"]',
      );
      if (!card || !apply) throw new Error("Missing card or Apply");
      return {
        cardRight: card.getBoundingClientRect().right,
        applyRight: apply.getBoundingClientRect().right,
      };
    });
    // Must not start from stale 960px origin outside the 720px card.
    expect(firstFrame.applyRight).toBeLessThanOrEqual(beforeRight + 2);
    expect(firstFrame.applyRight).toBeLessThanOrEqual(firstFrame.cardRight + 1);

    await waitForFrames(page, 45);
    const settled = await page.evaluate(() => {
      const card = document.querySelector<HTMLElement>(".kb-chat-review");
      const btns = [...document.querySelectorAll<HTMLButtonElement>(".kb-chat-actions button")];
      if (!card) throw new Error("Missing card");
      const cr = card.getBoundingClientRect();
      return {
        cardRight: cr.right,
        cardLeft: cr.left,
        maxRight: Math.max(...btns.map((b) => b.getBoundingClientRect().right)),
        minLeft: Math.min(...btns.map((b) => b.getBoundingClientRect().left)),
      };
    });
    expect(settled.maxRight).toBeLessThanOrEqual(settled.cardRight + 1);
    expect(settled.minLeft).toBeGreaterThanOrEqual(settled.cardLeft - 1);
  });
});

test.describe("receipt states (KBW-052)", () => {
  test("AC-001: sweep runs only while received, stops when overdue or applied, and nothing applied shows even if a message is sent meanwhile", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 960, height: 720 });
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await openChatScript(page, "light", "site-chat-script--receipt-states");
    await waitForFrames(page, 4);

    const barAnim = () =>
      page.locator(".kb-chat-ruler-bar").evaluate((el) => {
        const cs = getComputedStyle(el);
        return { name: cs.animationName, duration: cs.animationDuration };
      });
    const clickBar = (label: string) =>
      page.locator(".kb-chat-script-bar").getByRole("button", { name: label }).click();

    expect((await barAnim()).name).toBe("none");

    // Unconfirmed: NO sweep, NOT applied.
    await clickBar("Unconfirmed");
    await waitForFrames(page, 2);
    expect((await barAnim()).name).toBe("none");
    await expect(page.locator(".kb-chat-review")).toHaveAttribute("data-receipt", "unconfirmed");
    await expect(page.locator(".kb-chat-receipt")).toHaveText(/Sending your decision/);

    // Received: sweep runs at 1100ms, and sending a message keeps it received (not applied).
    await clickBar("Received");
    await waitForFrames(page, 2);
    const recv = await barAnim();
    expect(recv.name).toBe("kb-chat-sweep");
    expect(
      Number.parseFloat(recv.duration) * (recv.duration.endsWith("ms") ? 1 : 1000),
    ).toBeCloseTo(1100, 0);

    const field = page.getByRole("textbox", { name: "Message" });
    await field.fill("Keep checking while this saves");
    await field.press("Enter");
    await expect(
      page.locator(".kb-chat-turn", { hasText: "Keep checking while this saves" }),
    ).toBeVisible();
    await expect(page.locator(".kb-chat-review")).toHaveAttribute("data-receipt", "received");
    await expect(page.locator(".kb-chat-receipt")).toHaveText(/Decision received/);
    await expect(page.locator(".kb-chat-receipt")).not.toHaveText(/Applied/);
    expect((await barAnim()).name).toBe("kb-chat-sweep");

    // Overdue stops the sweep and offers only Check status.
    await clickBar("Overdue");
    await waitForFrames(page, 2);
    expect((await barAnim()).name).toBe("none");
    await expect(page.locator(".kb-chat-decide button")).toHaveCount(1);
    await expect(page.locator(".kb-chat-decide button")).toHaveText("Check status");

    // Applied stops the sweep and settles with the Applied receipt.
    await clickBar("Applied");
    await waitForFrames(page, 2);
    expect((await barAnim()).name).toBe("none");
    await expect(page.locator(".kb-chat-receipt")).toHaveText(/Applied/);
  });

  test("AC-002: conflict shakes once by at most 4px while keeping draft and proposed change untouched", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 960, height: 720 });
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await openChatScript(page, "light", "site-chat-script--receipt-states");
    await waitForFrames(page, 4);

    const field = page.getByRole("textbox", { name: "Message" });
    await field.fill("My unsent draft survives conflict");
    const changeBefore = await page.locator(".kb-chat-change").textContent();

    const shake = await page.evaluate(async () => {
      const card = document.querySelector<HTMLElement>(".kb-chat-review");
      const btn = [
        ...document.querySelectorAll<HTMLButtonElement>(".kb-chat-script-bar button"),
      ].find((b) => b.textContent?.trim() === "Conflict");
      if (!card || !btn) throw new Error("Missing card or Conflict button");
      const baseLeft = card.getBoundingClientRect().left;
      btn.click();
      await new Promise((r) => requestAnimationFrame(r));
      const animName = getComputedStyle(card).animationName;
      let maxDx = 0;
      let sawMove = false;
      for (let i = 0; i < 32; i++) {
        await new Promise((r) => requestAnimationFrame(r));
        const dx = Math.abs(card.getBoundingClientRect().left - baseLeft);
        if (dx > 0.2) sawMove = true;
        if (dx > maxDx) maxDx = dx;
      }
      const endDx = Math.abs(card.getBoundingClientRect().left - baseLeft);
      return { animName, maxDx, sawMove, endDx };
    });

    expect(shake.animName).toBe("kb-chat-conflict");
    expect(shake.sawMove).toBe(true);
    expect(shake.maxDx).toBeLessThanOrEqual(4.5);
    expect(shake.endDx).toBeLessThanOrEqual(0.5);
    await expect(field).toHaveValue("My unsent draft survives conflict");
    expect(await page.locator(".kb-chat-change").textContent()).toBe(changeBefore);
    await expect(page.locator(".kb-chat-delta")).toBeVisible();
  });

  test("AC-004: under reduced motion and forced colors, received, applied, and conflict still differ in words and border", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 960, height: 720 });
    await page.emulateMedia({ reducedMotion: "reduce", forcedColors: "active" });
    await openChatScript(page, "light", "site-chat-script--receipt-states");
    await waitForFrames(page, 4);

    const clickBar = (label: string) =>
      page.locator(".kb-chat-script-bar").getByRole("button", { name: label }).click();
    const readCard = () =>
      page.locator(".kb-chat-review").evaluate((card) => {
        const cs = getComputedStyle(card);
        const bar = card.querySelector<HTMLElement>(".kb-chat-ruler-bar");
        const shown = [
          ...card.querySelectorAll<HTMLElement>('.kb-chat-swap > span[data-shown="true"]'),
        ]
          .map((s) => s.textContent?.trim())
          .filter(Boolean)
          .join(" ");
        return {
          words: shown,
          border: `${cs.borderTopWidth} ${cs.borderTopStyle} ${cs.borderTopColor}`,
          cardAnim: cs.animationName,
          barAnim: bar ? getComputedStyle(bar).animationName : "none",
        };
      });

    await clickBar("Received");
    await waitForFrames(page, 2);
    const received = await readCard();

    await clickBar("Applied");
    await waitForFrames(page, 2);
    const applied = await readCard();

    await clickBar("Conflict");
    await waitForFrames(page, 2);
    const conflict = await readCard();

    expect(received.barAnim).toBe("none");
    expect(conflict.cardAnim).toBe("none");
    expect(new Set([received.words, applied.words, conflict.words]).size).toBe(3);
    expect(new Set([received.border, applied.border, conflict.border]).size).toBe(3);
  });
});

async function openTouchStory(page: Page, theme: "light" | "dark" = "light") {
  await page.goto(
    `${storybookOrigin}/iframe.html?id=site-chat--touch&viewMode=story&globals=theme:${theme}`,
  );
  await expect(chatRoot(page)).toBeVisible();
  await page.waitForFunction((mode) => document.documentElement.dataset.theme === mode, theme);
}

test.describe("touch controls (KBW-060)", () => {
  test("AC-001: every control in thread, review card, and composer is at least 44x44px at 320, 375, and 430px", async ({
    page,
  }) => {
    for (const viewport of [
      { width: 320, height: 640 },
      { width: 375, height: 667 },
      { width: 430, height: 780 },
    ]) {
      await page.setViewportSize(viewport);
      await openTouchStory(page);
      await expect(chatRoot(page)).toHaveAttribute("data-touch", "true");
      await expect(chatRoot(page)).toHaveAttribute("data-layout", "narrow");

      const report = await page.evaluate(() => {
        const root = document.querySelector<HTMLElement>(".kb-chat");
        if (!root) throw new Error("Missing .kb-chat");
        const tooSmall: { desc: string; width: number; height: number }[] = [];
        let checked = 0;
        let chipButtons = 0;

        for (const el of root.querySelectorAll<HTMLElement>('button, [role="tab"], textarea')) {
          if (el.closest("[inert], [hidden]")) continue;
          const rect = el.getBoundingClientRect();
          if (rect.width === 0 && rect.height === 0) continue;
          checked += 1;
          const desc = `${el.tagName.toLowerCase()}[${el.getAttribute("aria-label") ?? el.textContent?.trim().slice(0, 30) ?? ""}]`;

          if (el.closest(".kb-chat-chip")) {
            chipButtons += 1;
            const after = getComputedStyle(el, "::after");
            const hitW = Number.parseFloat(after.width);
            const hitH = Number.parseFloat(after.height);
            if (!(hitW >= 43.5 && hitH >= 43.5)) {
              tooSmall.push({ desc: `${desc}::after`, width: hitW, height: hitH });
            }
            continue;
          }

          if (rect.width < 43.5 || rect.height < 43.5) {
            tooSmall.push({
              desc,
              width: Math.round(rect.width * 10) / 10,
              height: Math.round(rect.height * 10) / 10,
            });
          }
        }

        const field = root.querySelector<HTMLTextAreaElement>("textarea");
        const fieldFontPx = field ? Number.parseFloat(getComputedStyle(field).fontSize) : 0;
        return { checked, chipButtons, tooSmall, fieldFontPx };
      });

      expect(report.checked).toBeGreaterThanOrEqual(10);
      expect(report.chipButtons).toBeGreaterThanOrEqual(1);
      expect(report.tooSmall).toEqual([]);
      expect(report.fieldFontPx).toBeGreaterThanOrEqual(16);
    }
  });

  test("AC-002: at 320px nothing scrolls sideways except code and change lines, and review buttons share one row", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await openTouchStory(page);
    await waitForFrames(page, 3);

    const layout = await page.evaluate(() => {
      const root = document.querySelector<HTMLElement>(".kb-chat");
      const review = document.querySelector<HTMLElement>(".kb-chat-review");
      const pre = document.querySelector<HTMLElement>(".kb-chat-prose pre");
      const diff = document.querySelector<HTMLElement>(".kb-chat-diff");
      if (!root || !review || !pre || !diff) throw new Error("Missing touch fixture elements");

      const overflowCheck = (selector: string) => {
        const el = document.querySelector<HTMLElement>(selector);
        if (!el) throw new Error(`Missing ${selector}`);
        return { selector, overflowX: Math.round((el.scrollWidth - el.clientWidth) * 10) / 10 };
      };

      const containers = [
        {
          selector: "documentElement",
          overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        },
        overflowCheck(".kb-chat"),
        overflowCheck(".kb-chat-scroll"),
        overflowCheck(".kb-chat-thread"),
        overflowCheck(".kb-chat-review"),
        overflowCheck(".kb-chat-dock"),
        overflowCheck(".kb-chat-well"),
        overflowCheck(".kb-chat-bar"),
      ];

      const reviewRect = review.getBoundingClientRect();
      const actionButtons = [
        ...review.querySelectorAll<HTMLButtonElement>(".kb-chat-actions button"),
      ].map((btn) => {
        const r = btn.getBoundingClientRect();
        return {
          text: btn.textContent?.trim() ?? "",
          top: Math.round(r.top * 10) / 10,
          bottom: Math.round(r.bottom * 10) / 10,
          left: Math.round(r.left * 10) / 10,
          right: Math.round(r.right * 10) / 10,
          width: Math.round(r.width * 10) / 10,
          height: Math.round(r.height * 10) / 10,
        };
      });

      return {
        containers,
        codeOverflowX: pre.scrollWidth - pre.clientWidth,
        diffOverflowX: diff.scrollWidth - diff.clientWidth,
        reviewLeft: Math.round(reviewRect.left * 10) / 10,
        reviewRight: Math.round(reviewRect.right * 10) / 10,
        actionButtons,
      };
    });

    for (const c of layout.containers) {
      expect(c.overflowX, `${c.selector} overflowed sideways`).toBeLessThanOrEqual(1);
    }
    expect(layout.codeOverflowX).toBeGreaterThan(0);
    expect(layout.diffOverflowX).toBeGreaterThan(0);

    expect(layout.actionButtons).toHaveLength(4);
    const first = layout.actionButtons[0];
    if (!first) throw new Error("Missing review action buttons");
    for (const btn of layout.actionButtons) {
      expect(
        Math.abs(btn.top - first.top),
        `${btn.text} wrapped to another row`,
      ).toBeLessThanOrEqual(1);
      expect(
        Math.abs(btn.bottom - first.bottom),
        `${btn.text} height mismatched row`,
      ).toBeLessThanOrEqual(1);
      expect(btn.left).toBeGreaterThanOrEqual(layout.reviewLeft - 1);
      expect(btn.right).toBeLessThanOrEqual(layout.reviewRight + 1);
      expect(btn.width).toBeGreaterThanOrEqual(43.5);
      expect(btn.height).toBeGreaterThanOrEqual(43.5);
    }
  });

  test("AC-003: evidence takes the chat's whole space, and Back returns to the same place and button", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await openTouchStory(page);
    const scroller = chatScroller(page);
    const compareBtn = page.getByRole("button", { name: "Compare" });
    await expect(compareBtn).toBeVisible();

    // Position the thread mid-scroll so the Compare button is comfortably in view with scrollTop > 0.
    const targetScroll = await scroller.evaluate((box) => {
      const maxScroll = Math.max(0, box.scrollHeight - box.clientHeight);
      const mid = Math.max(40, Math.round(maxScroll * 0.55));
      box.scrollTop = Math.min(mid, maxScroll);
      return box.scrollTop;
    });
    await waitForFrames(page, 4);
    expect(targetScroll).toBeGreaterThan(20);

    await compareBtn.scrollIntoViewIfNeeded();
    await waitForFrames(page, 4);
    const beforeScrollTop = await scroller.evaluate((box) => box.scrollTop);
    expect(beforeScrollTop).toBeGreaterThan(0);

    await compareBtn.click();
    const pane = chatDetailPane(page);
    await expect(pane).toBeVisible();
    await pane.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
    await waitForFrames(page, 2);

    const [chatBox, paneBox] = await Promise.all([
      chatRoot(page).boundingBox(),
      pane.boundingBox(),
    ]);
    if (!chatBox || !paneBox) throw new Error("Missing chat or pane box");
    expect(Math.abs(paneBox.x - chatBox.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(paneBox.y - chatBox.y)).toBeLessThanOrEqual(1);
    expect(Math.abs(paneBox.width - chatBox.width)).toBeLessThanOrEqual(1);
    expect(Math.abs(paneBox.height - chatBox.height)).toBeLessThanOrEqual(1);

    const backBtn = page.getByRole("button", { name: "Back to review" });
    await expect(backBtn).toBeVisible();
    await expect(backBtn).toBeFocused();
    const backBox = await backBtn.boundingBox();
    expect(backBox?.width ?? 0).toBeGreaterThanOrEqual(43.5);
    expect(backBox?.height ?? 0).toBeGreaterThanOrEqual(43.5);

    await backBtn.click();
    await expect(pane).toBeHidden();
    await waitForFrames(page, 4);
    await expect(compareBtn).toBeFocused();

    const afterScrollTop = await scroller.evaluate((box) => box.scrollTop);
    expect(Math.abs(afterScrollTop - beforeScrollTop)).toBeLessThanOrEqual(1);
  });
});

test.describe("detail stack (KBW-081)", () => {
  for (const mode of [
    { name: "wide", width: 960, height: 720, story: "site-chat-script--detail-stack" },
    { name: "narrow", width: 420, height: 720, story: "site-chat-script--detail-stack" },
    { name: "touch", width: 390, height: 720, story: "site-chat-script--detail-stack-touch" },
  ] as const) {
    test(`AC-001/AC-002 (${mode.name}): Back and Escape return to the exact control, keep scroll place and open row, then return to chat`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: mode.width, height: mode.height });
      await openChatScript(page, "light", mode.story);

      const field = page.getByRole("textbox", { name: "Message" });
      await field.fill("Keep unsent draft through detail stack");

      const waitingBtn = page.getByRole("button", { name: "Waiting on you", exact: true });
      await waitingBtn.click();
      const pane = chatDetailPane(page);
      await expect(pane).toBeVisible();
      await expect(pane.locator("header h3")).toHaveText("Waiting on you");

      if (mode.name === "wide") {
        await expect(pane.getByRole("button", { name: "Close Waiting on you" })).toBeVisible();
        await expect(pane.getByRole("button", { name: /Back to/i })).toHaveCount(0);
      } else {
        await expect(pane.getByRole("button", { name: "Back to chat" })).toBeVisible();
      }

      const activeBody = pane.locator(".kb-chat-pane-body:not([hidden])");
      await activeBody.evaluate((el) => {
        el.scrollTop = 220;
      });
      await waitForFrames(page, 2);

      const row8 = pane.getByRole("button", { name: "Row 8" });
      await row8.click();
      await expect(row8).toHaveAttribute("aria-expanded", "true");

      const inspect8 = pane.getByRole("button", { name: "Inspect check 8" });
      await inspect8.scrollIntoViewIfNeeded();
      await waitForFrames(page, 2);
      const savedScrollTop = await activeBody.evaluate((el) => el.scrollTop);
      expect(savedScrollTop).toBeGreaterThan(100);

      // Step into level 2 via Inspect check 8.
      await inspect8.click();
      await expect(pane.locator("header h3")).toHaveText("Build 8");
      const backNested = pane.getByRole("button", { name: "Back to waiting on you" });
      await expect(backNested).toBeVisible();
      await expect(backNested).toBeFocused();
      await expect(pane.getByRole("button", { name: /Close /i })).toHaveCount(0);

      // Back returns to level 1 with exact control focused, row still open, and scroll place kept.
      await backNested.click();
      await expect(pane.locator("header h3")).toHaveText("Waiting on you");
      await expect(row8).toHaveAttribute("aria-expanded", "true");
      await expect(inspect8).toBeFocused();
      const afterBackScroll = await activeBody.evaluate((el) => el.scrollTop);
      expect(Math.abs(afterBackScroll - savedScrollTop)).toBeLessThanOrEqual(1);

      // Step into level 2 again and return via Escape.
      await inspect8.click();
      await expect(pane.locator("header h3")).toHaveText("Build 8");
      await page.keyboard.press("Escape");
      await expect(pane.locator("header h3")).toHaveText("Waiting on you");
      await expect(row8).toHaveAttribute("aria-expanded", "true");
      await expect(inspect8).toBeFocused();
      const afterEscScroll = await activeBody.evaluate((el) => el.scrollTop);
      expect(Math.abs(afterEscScroll - savedScrollTop)).toBeLessThanOrEqual(1);

      // Escape at level 1 returns to chat trigger and keeps unsent draft intact.
      await page.keyboard.press("Escape");
      await expect(pane).toBeHidden();
      await expect(waitingBtn).toBeFocused();
      await expect(field).toHaveValue("Keep unsent draft through detail stack");
    });
  }

  test("AC-004: in wide panes the button that opened a view closes it, updates aria-expanded, and keeps focus", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 960, height: 720 });
    await openChatScript(page, "light", "site-chat-script--detail-stack");

    const waitingBtn = page.getByRole("button", { name: "Waiting on you", exact: true });
    const pane = chatDetailPane(page);

    await expect(waitingBtn).toHaveAttribute("aria-expanded", "false");
    await waitingBtn.click();
    await expect(pane).toBeVisible();
    await expect(waitingBtn).toHaveAttribute("aria-expanded", "true");

    // Pressing the opening button again closes the pane and keeps focus on it.
    await waitingBtn.click();
    await expect(pane).toBeHidden();
    await expect(waitingBtn).toHaveAttribute("aria-expanded", "false");
    await expect(waitingBtn).toBeFocused();

    // Also works when toggling closed from a nested level.
    await waitingBtn.click();
    await expect(pane).toBeVisible();
    await pane.getByRole("button", { name: "Row 1", exact: true }).click();
    await pane.getByRole("button", { name: "Inspect check 1", exact: true }).click();
    await expect(pane.locator("header h3")).toHaveText("Build 1");
    await waitingBtn.click();
    await expect(pane).toBeHidden();
    await expect(waitingBtn).toHaveAttribute("aria-expanded", "false");
    await expect(waitingBtn).toBeFocused();
  });
});

test.describe("full window layout (KBW-062)", () => {
  test("AC-001: at 1440 and 1920px the thread is centred, answers keep their line length, and evidence is at most 40rem wide", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 900, height: 720 });
    await openWideLayoutStory(page);
    const baseline = await measureAnswerLines(page, "a-1");
    expect(baseline.width).toBeCloseTo(480, 0);

    for (const width of [1440, 1920]) {
      await page.setViewportSize({ width, height: 800 });
      await waitForFrames(page, 4);

      const closedMetrics = await page.evaluate(() => {
        const main = document.querySelector<HTMLElement>(".kb-chat-main");
        const scroller = document.querySelector<HTMLElement>(".kb-chat-scroll");
        const thread = document.querySelector<HTMLElement>(".kb-chat-thread");
        const dock = document.querySelector<HTMLElement>(".kb-chat-dock");
        if (!main || !scroller || !thread || !dock)
          throw new Error("Missing main, scroller, thread, or dock");
        const mr = main.getBoundingClientRect();
        const sr = scroller.getBoundingClientRect();
        const tr = thread.getBoundingClientRect();
        const dr = dock.getBoundingClientRect();
        const leftGap = tr.left - sr.left;
        const rightGap = sr.left + scroller.clientWidth - tr.right;
        return {
          threadWidth: Math.round(tr.width),
          centerDiff: Math.abs(leftGap - rightGap),
          dockCenterDiff: Math.abs(dr.left - mr.left - (mr.right - dr.right)),
        };
      });
      expect(closedMetrics.threadWidth).toBeLessThanOrEqual(929);
      expect(closedMetrics.centerDiff).toBeLessThanOrEqual(2);
      expect(closedMetrics.dockCenterDiff).toBeLessThanOrEqual(2);

      const closedLines = await measureAnswerLines(page, "a-1");
      expect(Math.abs(closedLines.width - baseline.width)).toBeLessThanOrEqual(1);
      expect(closedLines.lines).toEqual(baseline.lines);

      // Open evidence: pane is at most 40rem (640px), both columns stay side by side, and thread stays centred.
      const inspectBtn = page.getByRole("button", { name: "Inspect evidence" });
      await inspectBtn.click();
      await expect(chatDetailPane(page)).toBeVisible();
      await waitForFrames(page, 4);

      const openMetrics = await page.evaluate(() => {
        const scroller = document.querySelector<HTMLElement>(".kb-chat-scroll");
        const thread = document.querySelector<HTMLElement>(".kb-chat-thread");
        const pane = document.querySelector<HTMLElement>(".kb-chat-pane");
        if (!scroller || !thread || !pane) throw new Error("Missing scroller, thread, or pane");
        const sr = scroller.getBoundingClientRect();
        const tr = thread.getBoundingClientRect();
        const pr = pane.getBoundingClientRect();
        const leftGap = tr.left - sr.left;
        const rightGap = sr.left + scroller.clientWidth - tr.right;
        return {
          paneWidth: Math.round(pr.width),
          centerDiff: Math.abs(leftGap - rightGap),
        };
      });
      expect(openMetrics.paneWidth).toBeLessThanOrEqual(640);
      expect(openMetrics.paneWidth).toBeGreaterThanOrEqual(320);
      expect(openMetrics.centerDiff).toBeLessThanOrEqual(2);

      await chatScroller(page).evaluate((box) => {
        box.scrollTop = 0;
      });
      await waitForFrames(page, 2);
      const [q1, a1] = await Promise.all([boxOf(page, "q-1"), boxOf(page, "a-1")]);
      expect(q1.x + q1.width).toBeLessThanOrEqual(a1.x);
      expect(Math.abs(q1.y - a1.y)).toBeLessThanOrEqual(2);

      const openLines = await measureAnswerLines(page, "a-1");
      expect(Math.abs(openLines.width - baseline.width)).toBeLessThanOrEqual(1);
      expect(openLines.lines).toEqual(baseline.lines);

      await page.getByRole("button", { name: "Close Evidence" }).click();
      await expect(chatDetailPane(page)).toBeHidden();
    }
  });

  test("AC-002: going from narrow to full window and back keeps the first visible turn, draft, cursor, open evidence and focus", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 420, height: 720 });
    await openWideLayoutStory(page);
    await expect(chatRoot(page)).toHaveAttribute("data-layout", "narrow");

    const scroller = chatScroller(page);
    const field = page.getByRole("textbox", { name: "Message" });

    // Scroll so q-2 is the first visible turn in narrow layout.
    await page.getByTestId("q-2").scrollIntoViewIfNeeded();
    await scroller.evaluate((box) => {
      const q2 = box.querySelector<HTMLElement>('[data-testid="q-2"]')?.closest(".kb-chat-turn");
      if (!q2) throw new Error("Missing q-2 turn");
      box.scrollTop = (q2 as HTMLElement).offsetTop;
    });
    await waitForFrames(page, 4);

    const firstVisibleTurnId = () =>
      scroller.evaluate((box) => {
        const boxTop = box.getBoundingClientRect().top;
        const turns = [...box.querySelectorAll<HTMLElement>(".kb-chat-turn")];
        const first = turns.find((t) => t.getBoundingClientRect().bottom > boxTop + 4);
        return first?.querySelector<HTMLElement>("[data-testid]")?.dataset.testid ?? null;
      });

    expect(await firstVisibleTurnId()).toBe("q-2");

    // Type a draft, put the cursor in the middle, and keep focus in the composer.
    await field.click();
    await field.fill("Keep this draft and cursor position");
    await field.evaluate((el: HTMLTextAreaElement) => {
      el.setSelectionRange(10, 10);
    });
    await expect(field).toBeFocused();

    // Expand narrow -> 1440px -> 1920px -> narrow while composer has focus.
    for (const width of [1440, 1920, 420]) {
      await page.setViewportSize({ width, height: 720 });
      await waitForFrames(page, 5);
      await expect(chatRoot(page)).toHaveAttribute("data-layout", width >= 760 ? "wide" : "narrow");
      expect(await firstVisibleTurnId()).toBe("q-2");
      await expect(field).toHaveValue("Keep this draft and cursor position");
      await expect(field).toBeFocused();
      const sel = await field.evaluate((el: HTMLTextAreaElement) => ({
        start: el.selectionStart,
        end: el.selectionEnd,
      }));
      expect(sel).toEqual({ start: 10, end: 10 });
    }

    // Open evidence in narrow, resize to 1440px, 1920px, and back to narrow: open evidence, focus, first visible turn, draft, and cursor survive.
    const inspectBtn = page.getByRole("button", { name: "Inspect evidence" });
    await inspectBtn.scrollIntoViewIfNeeded();
    await waitForFrames(page, 4);
    const turnWithEvidence = await firstVisibleTurnId();
    expect(turnWithEvidence).not.toBeNull();

    await inspectBtn.click();
    const pane = chatDetailPane(page);
    await expect(pane).toBeVisible();
    await expect(pane.getByRole("button", { name: "Back to review" })).toBeFocused();

    for (const width of [1440, 1920]) {
      await page.setViewportSize({ width, height: 720 });
      await waitForFrames(page, 5);
      await expect(chatRoot(page)).toHaveAttribute("data-layout", "wide");
      await expect(pane).toBeVisible();
      expect(await pane.evaluate((el) => el.contains(document.activeElement))).toBe(true);
      await expect(field).toHaveValue("Keep this draft and cursor position");
    }

    await page.setViewportSize({ width: 420, height: 720 });
    await waitForFrames(page, 5);
    await expect(chatRoot(page)).toHaveAttribute("data-layout", "narrow");
    await expect(pane).toBeVisible();
    expect(await pane.evaluate((el) => el.contains(document.activeElement))).toBe(true);

    // Closing evidence back in narrow reveals the same turn, draft, cursor, and trigger focus.
    await pane.getByRole("button", { name: "Back to review" }).click();
    await expect(pane).toBeHidden();
    await expect(inspectBtn).toBeFocused();
    expect(await firstVisibleTurnId()).toBe(turnWithEvidence);
    await expect(field).toHaveValue("Keep this draft and cursor position");
    const finalSel = await field.evaluate((el: HTMLTextAreaElement) => ({
      start: el.selectionStart,
      end: el.selectionEnd,
    }));
    expect(finalSel).toEqual({ start: 10, end: 10 });
  });
});

test.describe("new chat marker (KBW-080)", () => {
  test("AC-002: opening a new chat and going back leave focus somewhere useful and announce via the single polite live region", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 960, height: 720 });
    await openChatScript(page, "light", "site-chat-script--new-chat-marker");

    const status = chatRoot(page).locator('[role="status"]');
    await expect(status).toHaveCount(1);
    const field = page.getByRole("textbox", { name: "Message" });

    // Open new chat from answer.
    await page.getByRole("button", { name: "New chat from here" }).click();
    const marker = page.locator(".kb-chat-break");
    await expect(marker).toBeVisible();
    await expect(marker).toContainText("New chat from this answer. The first one is unchanged.");
    await expect(status).toHaveText("New chat from this answer.");
    await expect(field).toBeFocused();

    // Marker spans both columns in wide layout and suppresses any second hairline above the next question.
    const [q1, a1, markerBox, q2Border] = await Promise.all([
      boxOf(page, "q-1"),
      boxOf(page, "a-1"),
      marker.boundingBox(),
      page.getByTestId("q-2").evaluate((el) => {
        const turn = el.closest<HTMLElement>(".kb-chat-turn");
        if (!turn) return null;
        return {
          borderTopWidth: getComputedStyle(turn).borderTopWidth,
          beforeDisplay: getComputedStyle(turn, "::before").display,
        };
      }),
    ]);
    if (!markerBox) throw new Error("Missing marker box");
    expect(markerBox.x).toBeLessThanOrEqual(q1.x + 1);
    expect(markerBox.x + markerBox.width).toBeGreaterThanOrEqual(a1.x + a1.width - 1);
    expect(q2Border).toEqual({ borderTopWidth: "0px", beforeDisplay: "none" });

    // Going back returns to the first chat, announces it, and leaves focus on the message field.
    await marker.getByRole("button", { name: "Go back" }).click();
    await expect(marker).toBeHidden();
    await expect(status).toHaveText("Back in the first chat.");
    await expect(field).toBeFocused();
  });
});
