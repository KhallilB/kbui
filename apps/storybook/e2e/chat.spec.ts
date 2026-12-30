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
