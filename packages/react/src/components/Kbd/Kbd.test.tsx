import { render } from "@testing-library/react";
import { createRef } from "react";
import { expect, test } from "vitest";
import { Kbd } from "../../index";

test("keeps visual keys in order and exposes just the spoken shortcut", () => {
  const ref = createRef<HTMLElement>();
  render(
    <Kbd
      keys={["⌘", "K"]}
      label="Command K"
      size="sm"
      className="extra"
      data-size="lg"
      ref={ref}
    />,
  );
  const root = ref.current;
  if (!root) throw new Error("Missing forwarded ref");
  expect(root.tagName).toBe("KBD");
  expect(root).toHaveClass("kb-kbd", "extra");
  expect(root).toHaveAttribute("data-size", "sm");
  expect(root.querySelector(".kb-sr-only")?.textContent).toBe("Command K");
  expect(
    Array.from(root.querySelectorAll('kbd[aria-hidden="true"]'), (key) => key.textContent),
  ).toEqual(["⌘", "K"]);
});

test("reads repeated keys when the label is omitted", () => {
  const { container } = render(<Kbd keys={["Shift", "Shift"]} />);
  expect(container.querySelector(".kb-sr-only")?.textContent).toBe("Shift + Shift");
  expect(container.firstChild).toHaveAttribute("data-size", "md");
});
