import { expect, test } from "playwright/test";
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
