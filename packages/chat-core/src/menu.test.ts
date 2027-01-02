import { describe, expect, test } from "bun:test";
import { type MenuEntry, menuAt, menuMatches, pickMenu } from "./menu";

describe("menu", () => {
  test("AC-001: @ matches at start or after whitespace, and / matches only as the first character", () => {
    // @ at start, after space, and after newline.
    expect(menuAt("@rev", 4)).toEqual({ kind: "@", query: "rev", from: 0, to: 4 });
    expect(menuAt("Check @rev", 10)).toEqual({ kind: "@", query: "rev", from: 6, to: 10 });
    expect(menuAt("Line 1\n@rev", 11)).toEqual({ kind: "@", query: "rev", from: 7, to: 11 });
    expect(menuAt("Check @rev later", 10)).toEqual({ kind: "@", query: "rev", from: 6, to: 10 });

    // / only at index 0.
    expect(menuAt("/", 1)).toEqual({ kind: "/", query: "", from: 0, to: 1 });
    expect(menuAt("/recheck", 8)).toEqual({ kind: "/", query: "recheck", from: 0, to: 8 });
    expect(menuAt("/rec on r12", 4)).toEqual({ kind: "/", query: "rec", from: 0, to: 4 });

    // Emails, leading spaces before /, cursor before trigger, paths, and dates must never open a menu.
    expect(menuAt("@rev", 0)).toBeNull();
    expect(menuAt("Check @rev", 6)).toBeNull();
    expect(menuAt("/recheck", 0)).toBeNull();
    expect(menuAt("user@example.com", 16)).toBeNull();
    expect(menuAt(" /recheck", 9)).toBeNull();
    expect(menuAt("open src/menu.ts", 16)).toBeNull();
    expect(menuAt("check /etc/hosts", 16)).toBeNull();
    expect(menuAt("due 01/02/2027", 14)).toBeNull();
    expect(menuAt("plain text", 10)).toBeNull();
  });

  test("AC-002: matches start of any word ignoring case, preserves host order, and caps at 6", () => {
    const entries: readonly MenuEntry[] = [
      { id: "1", label: "Review Card" },
      { id: "2", label: "preview banner" },
      { id: "3", label: "src/chat-core/menu.ts" },
      { id: "4", label: "Core Rules" },
      { id: "5", label: "Core Actions" },
      { id: "6", label: "Core Receipts" },
      { id: "7", label: "Core Inbox" },
      { id: "8", label: "Core Pastes" },
      { id: "9", label: "Core Return" },
    ];

    // Word-start matching ignores case and rejects mid-word substrings ("preview" != "rev").
    expect(menuMatches(entries, "REV").map((e) => e.id)).toEqual(["1"]);
    expect(menuMatches(entries, "car").map((e) => e.id)).toEqual(["1"]);
    expect(menuMatches(entries, "menu").map((e) => e.id)).toEqual(["3"]);

    // Preserves host order and stops at 6 matches.
    expect(menuMatches(entries, "core").map((e) => e.id)).toEqual(["3", "4", "5", "6", "7", "8"]);
    expect(menuMatches(entries, "").map((e) => e.id)).toEqual(["1", "2", "3", "4", "5", "6"]);
  });

  test("AC-003: pickMenu returns updated text and cursor while leaving surrounding words untouched", () => {
    // @ mention at end of text appends a trailing space for continued typing.
    const endMatch = menuAt("Check @rev", 10);
    expect(endMatch).not.toBeNull();
    if (endMatch) {
      expect(pickMenu("Check @rev", endMatch, { label: "Review Card" })).toEqual({
        text: "Check Review Card ",
        cursor: 18,
      });
    }

    // @ mention in the middle of a sentence keeps surrounding words untouched without doubling spaces.
    const midText = "Check @rev before merging";
    const midMatch = menuAt(midText, 10);
    expect(midMatch).not.toBeNull();
    if (midMatch) {
      expect(pickMenu(midText, midMatch, { label: "Review Card" })).toEqual({
        text: "Check Review Card before merging",
        cursor: 17,
      });
    }

    // / command at start preserves leading slash without doubling and leaves trailing text intact.
    const cmdText = "/rec on r12";
    const cmdMatch = menuAt(cmdText, 4);
    expect(cmdMatch).not.toBeNull();
    if (cmdMatch) {
      expect(pickMenu(cmdText, cmdMatch, { label: "recheck" })).toEqual({
        text: "/recheck on r12",
        cursor: 8,
      });
      expect(
        pickMenu("/rec", { kind: "/", query: "rec", from: 0, to: 4 }, { label: "/recheck" }),
      ).toEqual({
        text: "/recheck",
        cursor: 8,
      });
    }

    // Mid-token cursor keeps query before cursor while replacing the full token suffix.
    const midCmd = menuAt("/recheck on r12", 4);
    expect(midCmd).toEqual({ kind: "/", query: "rec", from: 0, to: 8 });
    if (midCmd) {
      expect(pickMenu("/recheck on r12", midCmd, { label: "recheck" })).toEqual({
        text: "/recheck on r12",
        cursor: 8,
      });
    }

    const midMention = menuAt("Check @review later", 10);
    expect(midMention).toEqual({ kind: "@", query: "rev", from: 6, to: 13 });
    if (midMention) {
      expect(pickMenu("Check @review later", midMention, { label: "Review Card" })).toEqual({
        text: "Check Review Card later",
        cursor: 17,
      });
    }
  });
});
