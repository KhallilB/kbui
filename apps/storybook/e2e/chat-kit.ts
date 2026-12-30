import { expect, type Page } from "playwright/test";
import { internalStorybookURL as origin } from "./urls.ts";

export interface FrameShift {
  readonly frame: number;
  readonly timestamp: number;
  readonly deltaTop: number;
  readonly deltaLeft: number;
  readonly deltaWidth: number;
  readonly deltaHeight: number;
  readonly maxDelta: number;
}
export interface FrameSampleReport {
  readonly frames: number;
  readonly maxDelta: number;
  readonly shifts: readonly FrameShift[];
}
export interface FrameSampler {
  stop: () => Promise<FrameSampleReport>;
}
declare global {
  interface Window {
    __kbFrameSamplers?: Map<number, FrameSampler> | undefined;
    __kbChatClock?:
      | { advance: (ms: number) => void; step: () => void; reset: () => void; now: () => number }
      | undefined;
  }
}

let nextSamplerId = 1;
export const chatRoot = (page: Page) => page.locator(".kb-chat").first();
export const chatScroller = (page: Page) => chatRoot(page).locator(".kb-chat-scroll");
export const chatJumpButton = (page: Page) => chatRoot(page).locator(".kb-chat-jump button");
export const chatReturnHeader = (page: Page) => chatRoot(page).locator(".kb-chat-return");
export const chatDetailPane = (page: Page) => chatRoot(page).locator(".kb-chat-pane");

export async function openChatScript(
  page: Page,
  theme: "light" | "dark" = "light",
  story = "site-chat-script--default",
) {
  await page.goto(`${origin}/iframe.html?id=${story}&viewMode=story&globals=theme:${theme}`);
  await expect(chatRoot(page)).toBeVisible();
  await page.waitForFunction((mode) => document.documentElement.dataset.theme === mode, theme);
  await page.waitForFunction(() => typeof window.__kbChatClock?.advance === "function");
}

export const chatClockMs = (page: Page) =>
  page.evaluate(() => {
    if (!window.__kbChatClock) throw new Error("Missing chat script clock");
    return window.__kbChatClock.now();
  });
export const advanceChatClock = (page: Page, ms: number) =>
  page.evaluate((delta) => {
    if (!window.__kbChatClock) throw new Error("Missing chat script clock");
    window.__kbChatClock.advance(delta);
  }, ms);
export const waitForFrames = (page: Page, count: number) =>
  page.evaluate(
    (frames) =>
      new Promise<void>((resolve) => {
        let left = frames;
        const tick = () => (left-- <= 0 ? resolve() : requestAnimationFrame(tick));
        requestAnimationFrame(tick);
      }),
    count,
  );

/** Measures an element's bounding rect on every requestAnimationFrame until stopped. */
export async function startFrameSampler(
  page: Page,
  selector: string,
  options: { readonly threshold?: number | undefined } = {},
): Promise<FrameSampler> {
  const id = nextSamplerId++;
  const threshold = options.threshold ?? 1;
  await page.evaluate(
    ({ id, selector, threshold }) =>
      new Promise<void>((resolve, reject) => {
        const target = document.querySelector(selector);
        if (!target) return reject(new Error(`Frame sampler target not found: ${selector}`));
        if (!window.__kbFrameSamplers) window.__kbFrameSamplers = new Map();
        const samplers = window.__kbFrameSamplers;
        let [stopped, rafId, frames, maxDelta, disconnected] = [false, 0, 0, 0, false];
        let base: DOMRect | null = null;
        const shifts: FrameShift[] = [];
        const tick = (timestamp: number) => {
          if (stopped) return;
          // Queue the next tick first so per-frame measurements run before same-frame mutations.
          rafId = requestAnimationFrame(tick);
          if (!target.isConnected) {
            disconnected = true;
            return;
          }
          const rect = target.getBoundingClientRect();
          if (!base) {
            base = rect;
            return resolve();
          }
          frames += 1;
          const [deltaTop, deltaLeft, deltaWidth, deltaHeight] = [
            Math.abs(rect.top - base.top),
            Math.abs(rect.left - base.left),
            Math.abs(rect.width - base.width),
            Math.abs(rect.height - base.height),
          ];
          const max = Math.max(deltaTop, deltaLeft, deltaWidth, deltaHeight);
          if (max > maxDelta) maxDelta = max;
          if (max > threshold)
            shifts.push({
              frame: frames,
              timestamp,
              deltaTop,
              deltaLeft,
              deltaWidth,
              deltaHeight,
              maxDelta: max,
            });
        };
        samplers.set(id, {
          stop: () =>
            new Promise<FrameSampleReport>((finish, fail) => {
              requestAnimationFrame(() => {
                stopped = true;
                cancelAnimationFrame(rafId);
                samplers.delete(id);
                if (disconnected) fail(new Error(`Frame sampler target disconnected: ${selector}`));
                else finish({ frames, maxDelta, shifts });
              });
            }),
        });
        rafId = requestAnimationFrame(tick);
      }),
    { id, selector, threshold },
  );
  return {
    stop: () =>
      page.evaluate(async (samplerId) => {
        const sampler = window.__kbFrameSamplers?.get(samplerId);
        if (!sampler) throw new Error(`Missing frame sampler: ${samplerId}`);
        return sampler.stop();
      }, id),
  };
}

export async function sampleFrames(
  page: Page,
  selector: string,
  during: () => Promise<void>,
  options: { readonly threshold?: number | undefined } = {},
): Promise<FrameSampleReport> {
  const sampler = await startFrameSampler(page, selector, options);
  try {
    await during();
  } catch (error) {
    await sampler.stop().catch(() => {});
    throw error;
  }
  return sampler.stop();
}
