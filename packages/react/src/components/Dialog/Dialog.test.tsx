import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef } from "react";
import { describe, expect, test, vi } from "vitest";
import { Button } from "../Button/Button";
import { Dialog } from "./Dialog";

function Example() {
  return (
    <Dialog>
      <Dialog.Trigger render={<Button />}>Open</Dialog.Trigger>
      <Dialog.Content title="Delete project" description="Cannot be undone.">
        <Dialog.Actions>
          <Dialog.Close render={<Button variant="ghost" />}>Cancel</Dialog.Close>
          <Button variant="danger">Delete</Button>
        </Dialog.Actions>
      </Dialog.Content>
    </Dialog>
  );
}

describe("Dialog", () => {
  test("drawer shorthand naming stays inside its persistent header", async () => {
    render(
      <Dialog defaultOpen>
        <Dialog.Content layout="drawer" title="Review" description="Supporting details">
          <Dialog.Body>Context</Dialog.Body>
        </Dialog.Content>
      </Dialog>,
    );
    const popup = await screen.findByRole("dialog", { name: "Review" });
    const header = popup.querySelector(".kb-dialog-header");
    expect(header?.contains(screen.getByRole("heading", { name: "Review" }))).toBe(true);
    expect(header?.textContent).toContain("Supporting details");
    expect(popup).toHaveAccessibleDescription("Supporting details");
  });

  test("drawer layout keeps modal naming, sections and focus return", async () => {
    render(
      <Dialog>
        <Dialog.Trigger render={<Button />}>Review project</Dialog.Trigger>
        <Dialog.Content layout="drawer">
          <Dialog.Header>
            <Dialog.Title>Project review</Dialog.Title>
          </Dialog.Header>
          <Dialog.Body>Supporting context</Dialog.Body>
          <Dialog.Footer>
            <Dialog.Close render={<Button />}>Return to project</Dialog.Close>
          </Dialog.Footer>
        </Dialog.Content>
      </Dialog>,
    );
    const trigger = screen.getByRole("button", { name: "Review project" });
    await userEvent.click(trigger);
    const popup = await screen.findByRole("dialog", { name: "Project review" });
    expect(popup.getAttribute("data-layout")).toBe("drawer");
    expect(popup.querySelector(".kb-dialog-body")).toHaveTextContent("Supporting context");
    await userEvent.click(screen.getByRole("button", { name: "Return to project" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() => expect(trigger).toHaveFocus());
  });

  test("is closed until the trigger is clicked", async () => {
    render(<Example />);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Open" }));
    const dialog = await screen.findByRole("dialog", { name: "Delete project" });
    expect(dialog).toHaveClass("kb-dialog-popup");
    expect(dialog).toHaveAttribute("data-open");
    expect(dialog).toHaveAccessibleDescription("Cannot be undone.");
    expect(document.querySelector(".kb-dialog-backdrop")).toBeInTheDocument();
    expect(document.querySelector(".kb-dialog-actions")).toContainElement(
      screen.getByRole("button", { name: "Delete" }),
    );
  });

  test("close button closes it", async () => {
    render(<Example />);
    await userEvent.click(screen.getByRole("button", { name: "Open" }));
    await screen.findByRole("dialog");
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  test("escape closes it", async () => {
    render(<Example />);
    await userEvent.click(screen.getByRole("button", { name: "Open" }));
    await screen.findByRole("dialog");
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  test("composes Title and Description when props are omitted", async () => {
    render(
      <Dialog defaultOpen>
        <Dialog.Content>
          <Dialog.Title>Custom</Dialog.Title>
          <Dialog.Description>Body</Dialog.Description>
        </Dialog.Content>
      </Dialog>,
    );
    const dialog = await screen.findByRole("dialog", { name: "Custom" });
    expect(dialog.querySelector(".kb-dialog-title")).toHaveTextContent("Custom");
    expect(dialog.querySelector(".kb-dialog-description")).toHaveTextContent("Body");
    expect(dialog).toHaveAccessibleDescription("Body");
  });

  test("controlled open stays open until the parent updates", async () => {
    const onOpenChange = vi.fn();
    render(
      <Dialog open onOpenChange={onOpenChange}>
        <Dialog.Content title="T">
          <Dialog.Close render={<Button />}>Close</Dialog.Close>
        </Dialog.Content>
      </Dialog>,
    );
    await userEvent.click(await screen.findByRole("button", { name: "Close" }));
    expect(onOpenChange).toHaveBeenCalled();
    expect(onOpenChange.mock.calls[0]?.[0]).toBe(false);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  test("className merges with the anatomy class", async () => {
    render(
      <Dialog defaultOpen>
        <Dialog.Content title="T" className="extra" />
      </Dialog>,
    );
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveClass("kb-dialog-popup", "extra");
  });

  test("classNames reaches the backdrop", async () => {
    render(
      <Dialog defaultOpen>
        <Dialog.Content title="T" classNames={{ backdrop: "dim" }} />
      </Dialog>,
    );
    await screen.findByRole("dialog");
    expect(document.querySelector(".kb-dialog-backdrop")).toHaveClass("dim");
  });

  test("accepts a ReactNode title", async () => {
    render(
      <Dialog defaultOpen>
        <Dialog.Content title={<span>Rich</span>} />
      </Dialog>,
    );
    expect(await screen.findByRole("dialog", { name: "Rich" })).toBeInTheDocument();
  });

  test("trigger via render={<Button />} keeps kb-button and announces a dialog", () => {
    render(<Example />);
    const trigger = screen.getByRole("button", { name: "Open" });
    expect(trigger).toHaveClass("kb-button");
    expect(trigger).toHaveAttribute("aria-haspopup", "dialog");
  });
});

test("section slots preserve native refs, semantics and caller classes", async () => {
  const content = createRef<HTMLDivElement>();
  const body = createRef<HTMLDivElement>();
  render(
    <Dialog defaultOpen>
      <Dialog.Content ref={content}>
        <Dialog.Header className="surface-heading">
          <Dialog.Title>Review draft</Dialog.Title>
          <Dialog.Description>Local preview.</Dialog.Description>
        </Dialog.Header>
        <Dialog.Body ref={body} role="region" aria-label="Draft">
          Retained selection
        </Dialog.Body>
        <Dialog.Footer>
          <Dialog.Actions>
            <Dialog.Close render={<Button />}>Return</Dialog.Close>
          </Dialog.Actions>
        </Dialog.Footer>
      </Dialog.Content>
    </Dialog>,
  );
  const dialog = await screen.findByRole("dialog", { name: "Review draft" });
  expect(content.current).toBe(dialog);
  expect(dialog).toHaveAccessibleDescription("Local preview.");
  expect(body.current).toBe(screen.getByRole("region", { name: "Draft" }));
  expect(body.current).toHaveClass("kb-dialog-body");
  expect(dialog.querySelector(".kb-dialog-header")).toHaveClass("surface-heading");
  expect(dialog.querySelector(".kb-dialog-footer")).toContainElement(
    screen.getByRole("button", { name: "Return" }),
  );
});

test("marks dialog popup as a floating overlay surface", async () => {
  render(
    <Dialog defaultOpen>
      <Dialog.Content title="Floating check">
        <Dialog.Actions>
          <Button variant="primary">Save</Button>
        </Dialog.Actions>
      </Dialog.Content>
    </Dialog>,
  );
  const dialog = await screen.findByRole("dialog", { name: "Floating check" });
  expect(dialog).toHaveAttribute("data-kb-surface", "floating");
  expect(dialog).toHaveAttribute("data-kb-overlay-surface");

  vi.spyOn(dialog, "getBoundingClientRect").mockReturnValue(
    DOMRect.fromRect({ x: 100, y: 50, width: 400, height: 300 }),
  );
  fireEvent.pointerMove(dialog, { clientX: 220, clientY: 110, pointerType: "mouse" });
  expect(dialog.style.getPropertyValue("--_kb-rim-x")).toBe("120.0px");
  expect(dialog.style.getPropertyValue("--_kb-rim-y")).toBe("60.0px");
  expect(dialog.style.getPropertyValue("--_kb-rim-active")).toBe("1");

  fireEvent.pointerLeave(dialog);
  expect(dialog.style.getPropertyValue("--_kb-rim-active")).toBe("0");
});

test("drawer dismisses on a committed pull gesture and snaps back on a short drag", async () => {
  const onOpenChange = vi.fn();
  render(
    <Dialog defaultOpen onOpenChange={onOpenChange}>
      <Dialog.Content layout="drawer" title="Pull drawer">
        <Dialog.Body>Details</Dialog.Body>
      </Dialog.Content>
    </Dialog>,
  );
  const popup = await screen.findByRole("dialog", { name: "Pull drawer" });
  vi.spyOn(popup, "getBoundingClientRect").mockReturnValue(
    DOMRect.fromRect({ x: 600, y: 0, width: 320, height: 800 }),
  );

  function sendPointer(
    target: Element | Window,
    type: string,
    init: { pointerId: number; clientX: number; clientY: number; isPrimary?: boolean },
    timeStamp: number,
  ) {
    const event = new MouseEvent(type, {
      bubbles: true,
      cancelable: true,
      clientX: init.clientX,
      clientY: init.clientY,
    });
    Object.defineProperties(event, {
      pointerId: { value: init.pointerId },
      isPrimary: { value: init.isPrimary ?? true },
      timeStamp: { value: timeStamp },
    });
    fireEvent(target, event);
  }

  // Slow short drag (30px over 250ms) stays below distance and velocity thresholds.
  const backdrop = document.querySelector<HTMLElement>(".kb-dialog-backdrop");
  sendPointer(popup, "pointerdown", { pointerId: 1, clientX: 620, clientY: 120 }, 100);
  sendPointer(window, "pointermove", { pointerId: 1, clientX: 650, clientY: 120 }, 350);
  expect(backdrop).toHaveAttribute("data-dragging");
  expect(Number(backdrop?.style.getPropertyValue("--_kb-drag-progress"))).toBeGreaterThan(0);
  sendPointer(window, "pointerup", { pointerId: 1, clientX: 650, clientY: 120 }, 400);
  expect(backdrop).not.toHaveAttribute("data-dragging");
  expect(backdrop?.style.getPropertyValue("--_kb-drag-progress")).toBe("");
  expect(onOpenChange).not.toHaveBeenCalled();
  expect(screen.getByRole("dialog", { name: "Pull drawer" })).toBeInTheDocument();

  // Long pull past 35% of drawer width commits dismissal.
  sendPointer(popup, "pointerdown", { pointerId: 2, clientX: 620, clientY: 120 }, 500);
  sendPointer(window, "pointermove", { pointerId: 2, clientX: 780, clientY: 120 }, 620);
  sendPointer(window, "pointerup", { pointerId: 2, clientX: 780, clientY: 120 }, 640);
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  expect(onOpenChange).toHaveBeenCalledWith(false, expect.anything());
});

test("mobile drawer respects inner scrollTop > 0 before hijacking vertical drag", async () => {
  const originalWidth = window.innerWidth;
  Object.defineProperty(window, "innerWidth", { value: 390, configurable: true });
  try {
    render(
      <Dialog defaultOpen>
        <Dialog.Content layout="drawer" title="Scrollable sheet">
          <Dialog.Body data-testid="sheet-body">Long content</Dialog.Body>
        </Dialog.Content>
      </Dialog>,
    );
    const popup = await screen.findByRole("dialog", { name: "Scrollable sheet" });
    const body = screen.getByTestId("sheet-body");
    Object.defineProperty(body, "scrollTop", { value: 40, configurable: true });
    vi.spyOn(popup, "getBoundingClientRect").mockReturnValue(
      DOMRect.fromRect({ x: 0, y: 200, width: 390, height: 500 }),
    );

    fireEvent.pointerDown(body, { pointerId: 3, clientX: 180, clientY: 260, isPrimary: true });
    fireEvent.pointerMove(window, { pointerId: 3, clientX: 180, clientY: 500 });
    fireEvent.pointerUp(window, { pointerId: 3, clientX: 180, clientY: 500 });
    expect(screen.getByRole("dialog", { name: "Scrollable sheet" })).toBeInTheDocument();
  } finally {
    Object.defineProperty(window, "innerWidth", { value: originalWidth, configurable: true });
  }
});
