import { describe, expect, test } from "bun:test";
import { createDraftController } from "./controllers";
import { isLongPaste, sizeOf } from "./pastes";

const makeLines = (n: number, line = "line") =>
  Array.from({ length: n }, (_, i) => `${line} ${i + 1}`).join("\n");

describe("pastes", () => {
  test("AC-001: classifies >12 lines or >1,200 chars as long pastes and ignores trailing blank lines", () => {
    const twelveLines = makeLines(12);
    const thirteenLines = makeLines(13);
    const twelveHundredChars = "a".repeat(1200);
    const twelveHundredOneChars = "a".repeat(1201);
    // Exactly 12 lines and 1,200 chars: 12 lines of 99 chars + 11 newlines = 1,199, plus 1 char = 1,200.
    const atBothLimits = [
      ...Array.from({ length: 11 }, () => "x".repeat(99)),
      "x".repeat(100),
    ].join("\n");

    expect(atBothLimits.split("\n")).toHaveLength(12);
    expect(atBothLimits).toHaveLength(1200);

    expect(isLongPaste("")).toBe(false);
    expect(isLongPaste(twelveLines)).toBe(false);
    expect(isLongPaste(twelveHundredChars)).toBe(false);
    expect(isLongPaste(atBothLimits)).toBe(false);

    // Trailing blank lines (and spaces on them) must not push text over either limit.
    expect(isLongPaste(`${twelveLines}\n\n   \n\t\n`)).toBe(false);
    expect(isLongPaste(`${twelveHundredChars}\n\n\r\n`)).toBe(false);
    expect(isLongPaste(`${atBothLimits}\n\n\n`)).toBe(false);

    expect(isLongPaste(thirteenLines)).toBe(true);
    expect(isLongPaste(twelveHundredOneChars)).toBe(true);
    expect(isLongPaste(`${thirteenLines}\n\n`)).toBe(true);

    // sizeOf reports line count above 12 lines (ignoring trailing blanks), and word count otherwise.
    expect(sizeOf(thirteenLines)).toBe("13 lines");
    expect(sizeOf(`${thirteenLines}\n\n   \n`)).toBe("13 lines");
    expect(sizeOf(twelveHundredOneChars)).toBe("1 word");
    expect(sizeOf(`${"word ".repeat(240)}end`)).toBe("241 words");
    expect(sizeOf("   ")).toBe("0 words");
  });

  test("AC-001: draft controller stores paste text verbatim and removes by id", () => {
    const controller = createDraftController();
    const raw = `${makeLines(13)}\n\n`;
    const added = controller.addPaste(raw);

    expect(added.text).toBe(raw);
    expect(added.summary).toBe("13 lines");
    expect(controller.getSnapshot().pastes).toEqual([added]);

    const beforeNoop = controller.getSnapshot();
    expect(controller.removePaste("missing-id")).toBe(beforeNoop);

    controller.removePaste(added.id);
    expect(controller.getSnapshot().pastes).toEqual([]);
  });

  test("AC-003: inlinePaste inserts exact paste text at cursor, removes the paste, and returns the new cursor", () => {
    const controller = createDraftController({ text: "Check  now" });
    const exact = `${makeLines(13)}\n`;
    const paste = controller.addPaste(exact);

    const nextCursor = controller.inlinePaste(paste.id, 6);
    expect(nextCursor).toBe(6 + exact.length);
    expect(controller.getSnapshot().text).toBe(`Check ${exact} now`);
    expect(controller.getSnapshot().pastes).toEqual([]);

    // Start (0) and out-of-range cursors clamp cleanly without losing text.
    const head = controller.addPaste("HEAD:");
    expect(controller.inlinePaste(head.id, -5)).toBe(5);
    expect(controller.getSnapshot().text.startsWith("HEAD:Check ")).toBe(true);

    const tail = controller.addPaste(":TAIL");
    const lenBeforeTail = controller.getSnapshot().text.length;
    expect(controller.inlinePaste(tail.id, 9999)).toBe(lenBeforeTail + 5);
    expect(controller.getSnapshot().text.endsWith(":TAIL")).toBe(true);

    // Unknown paste id returns null and preserves snapshot identity.
    const snap = controller.getSnapshot();
    expect(controller.inlinePaste("unknown", 0)).toBeNull();
    expect(controller.getSnapshot()).toBe(snap);
  });
});
