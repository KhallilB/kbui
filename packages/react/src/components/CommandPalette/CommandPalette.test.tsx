import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef, useState } from "react";
import { describe, expect, it, vi } from "vitest";
import {
  CommandPalette,
  type CommandPaletteItem,
  type CommandPaletteProps,
} from "./CommandPalette";

const items: CommandPaletteItem[] = [
  { value: "new", label: "New project", keywords: ["create"] },
  { value: "archive", label: "Archive project", disabled: true },
  { value: "cafe", label: "Café settings", description: "Opening hours and menu" },
  { value: "docs", label: "Open documentation", keywords: ["Référence"] },
];

function Palette(props: Partial<CommandPaletteProps>) {
  return (
    <CommandPalette
      items={items}
      onSelect={() => {}}
      trigger={<button type="button">Open palette</button>}
      {...props}
    />
  );
}

async function openPalette(props: Partial<CommandPaletteProps> = {}) {
  const user = userEvent.setup();
  const view = render(<Palette {...props} />);
  await user.click(screen.getByRole("button", { name: "Open palette" }));
  const input = await screen.findByRole("combobox");
  await waitFor(() => expect(input).toHaveFocus());
  return { user, input, ...view };
}

const names = () => screen.queryAllByRole("option").map((option) => option.textContent);
const active = () => {
  const id = screen.getByRole("combobox").getAttribute("aria-activedescendant");
  return (id && document.getElementById(id)?.textContent) || null;
};
const closed = () => waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

describe("CommandPalette", () => {
  it("opens a named dialog with a focused combobox that controls an always-shown listbox", async () => {
    const ref = createRef<HTMLInputElement>();
    const { input } = await openPalette({ ref });

    expect(ref.current).toBe(input);
    expect(screen.getByRole("dialog", { name: "Command palette" })).toBeInTheDocument();
    expect(input).toHaveAccessibleName("Command palette");
    expect(input).toHaveAttribute("aria-expanded", "true");
    const list = screen.getByRole("listbox", { name: "Command palette" });
    expect(input).toHaveAttribute("aria-controls", list.id);
    await waitFor(() => expect(active()).toBe("New project"));
    expect(screen.getByRole("option", { name: /Café settings.*Opening hours/ })).toBeVisible();
  });

  it("moves the active option with arrows, Home and End, skipping disabled items", async () => {
    const { user, input } = await openPalette();
    await waitFor(() => expect(active()).toBe("New project"));

    await user.keyboard("{ArrowDown}");
    await waitFor(() => expect(active()).toMatch("Café settings"));
    await user.keyboard("{End}");
    await waitFor(() => expect(active()).toBe("Open documentation"));
    await user.keyboard("{Home}");
    await waitFor(() => expect(active()).toBe("New project"));
    await user.keyboard("{ArrowUp}");
    await waitFor(() => expect(active()).toBe("Open documentation"));
    await user.keyboard("{ArrowDown}");
    await waitFor(() => expect(active()).toBe("New project"));
    expect(input).toHaveFocus();
  });

  it("filters without case or accents, needs every term and searches all text", async () => {
    const { input } = await openPalette();

    for (const [value, expected] of [
      ["CAFE hours", ["Café settingsOpening hours and menu"]],
      ["create", ["New project"]],
      ["reference", ["Open documentation"]],
      ["project hours", []],
    ] as const) {
      fireEvent.change(input, { target: { value } });
      expect(names()).toEqual(expected);
    }
  });

  it("makes the first enabled match active after each query change", async () => {
    const { user, input } = await openPalette();
    await user.keyboard("{End}");

    await user.type(input, "project");
    expect(names()).toEqual(["New project", "Archive project"]);
    await waitFor(() => expect(active()).toBe("New project"));
    await user.clear(input);
    await user.type(input, "archive");
    expect(screen.getByRole("option")).toHaveAttribute("aria-disabled", "true");
    await waitFor(() => expect(active()).toBeNull());
    await user.clear(input);
    await user.type(input, "o");
    await waitFor(() => expect(active()).toBe("New project"));
    await user.keyboard("{End}p");
    expect(names()).toHaveLength(2);
    await waitFor(() => expect(active()).toMatch("Café settings"));
  });

  it("selects once on Enter, closes, and resets the query on reopen", async () => {
    const onSelect = vi.fn();
    const onOpenChange = vi.fn();
    const { user, input } = await openPalette({ onSelect, onOpenChange });
    await user.type(input, "cafe");
    await waitFor(() => expect(active()).toMatch("Café settings"));

    await user.keyboard("{Enter}");
    expect(onSelect).toHaveBeenCalledExactlyOnceWith(items[2]);
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
    await closed();
    await user.click(screen.getByRole("button", { name: "Open palette" }));
    expect(await screen.findByRole("combobox")).toHaveValue("");
    expect(names()).toHaveLength(4);
  });

  it("ignores held Enter, so a repeat neither selects again nor reopens", async () => {
    const onSelect = vi.fn();
    const { user } = await openPalette({ onSelect });
    await waitFor(() => expect(active()).toBe("New project"));

    await user.keyboard("{Enter>}");
    await closed();
    const opener = screen.getByRole("button", { name: "Open palette" });
    await waitFor(() => expect(opener).toHaveFocus());
    expect(fireEvent.keyDown(opener, { key: "Enter", repeat: true })).toBe(false);
    fireEvent.keyDown(opener, { key: "Enter" });
    expect(fireEvent.keyDown(opener, { key: "Enter", repeat: true })).toBe(true);
    expect(onSelect).toHaveBeenCalledOnce();
  });

  it("selects once on a double click, and ignores disabled rows", async () => {
    const onSelect = vi.fn();
    const { user } = await openPalette({ onSelect });

    await user.click(screen.getByRole("option", { name: "Archive project" }));
    expect(onSelect).not.toHaveBeenCalled();
    expect(screen.getByRole("combobox")).toHaveFocus();
    // The second click of a double click on the opener lands on the row under it.
    fireEvent.click(screen.getByRole("option", { name: "New project" }), { detail: 2 });
    expect(onSelect).not.toHaveBeenCalled();
    await user.dblClick(screen.getByRole("option", { name: "Open documentation" }));
    expect(onSelect).toHaveBeenCalledExactlyOnceWith(items[3]);
    await closed();
  });

  it("stays open on Enter with no matches and never selects while composing", async () => {
    const onSelect = vi.fn();
    const { user, input } = await openPalette({ onSelect });
    await waitFor(() => expect(active()).toBe("New project"));

    fireEvent.keyDown(input, { key: "Enter", keyCode: 229 });
    fireEvent.keyDown(input, { key: "Enter", isComposing: true });
    expect(onSelect).not.toHaveBeenCalled();
    await user.type(input, "zzz");
    await user.keyboard("{Enter}");
    expect(onSelect).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("No results");
  });

  it("closes on the first Escape with a query and returns focus to the opener", async () => {
    const { user, input } = await openPalette();
    await user.type(input, "new");

    await user.keyboard("{Escape}");
    await closed();
    await waitFor(() => expect(screen.getByRole("button", { name: "Open palette" })).toHaveFocus());
  });

  it("returns focus to what was focused when opened by the app's own shortcut", async () => {
    function App() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <input aria-label="Title" onKeyDown={(event) => event.key === "/" && setOpen(true)} />
          <CommandPalette items={items} onSelect={() => {}} open={open} onOpenChange={setOpen} />
        </>
      );
    }
    const user = userEvent.setup();
    render(<App />);
    const title = screen.getByRole("textbox", { name: "Title" });
    await user.type(title, "/");
    await waitFor(() => expect(screen.getByRole("combobox")).toHaveFocus());

    await user.keyboard("{Escape}");
    await closed();
    await waitFor(() => expect(title).toHaveFocus());
  });

  it("stays usable when a controlled parent refuses to close", async () => {
    const onSelect = vi.fn();
    const onOpenChange = vi.fn();
    const user = userEvent.setup();
    render(
      <CommandPalette
        items={items}
        onSelect={onSelect}
        open
        onOpenChange={onOpenChange}
        filter={(item, query) => item.value.startsWith(query)}
        emptyMessage="Nothing here"
      />,
    );
    const input = await screen.findByRole("combobox");
    await waitFor(() => expect(input).toHaveFocus());
    await user.type(input, "d");
    expect(names()).toEqual(["Open documentation"]);

    await user.keyboard("{Enter}");
    await user.keyboard("{Enter}");
    expect(onSelect).toHaveBeenCalledTimes(2);
    expect(onOpenChange).toHaveBeenCalledWith(false);
    await user.click(screen.getByRole("option"));
    expect(onSelect).toHaveBeenCalledTimes(3);
    expect(input).toHaveValue("d");
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
    await user.keyboard("x");
    expect(screen.getByRole("status")).toHaveTextContent("Nothing here");
  });

  it("keeps a valid active option when items change while open", async () => {
    const { user, rerender } = await openPalette();
    await user.keyboard("{End}");
    await waitFor(() => expect(active()).toBe("Open documentation"));

    rerender(<Palette items={items.slice(0, 3)} />);
    await waitFor(() => expect(active()).toBe("New project"));
    rerender(<Palette items={[]} />);
    await waitFor(() => expect(active()).toBeNull());
    rerender(<Palette />);
    await waitFor(() => expect(active()).toBe("New project"));
  });

  it("keeps the same option active when items arrive around it", async () => {
    const onSelect = vi.fn();
    const added = { value: "added", label: "Added later" };
    const { user, rerender } = await openPalette({ onSelect });
    await waitFor(() => expect(active()).toBe("New project"));

    rerender(<Palette onSelect={onSelect} items={[added, ...items]} />);
    await waitFor(() => expect(active()).toBe("New project"));
    // A query that leaves every match in place starts again from the first.
    await user.keyboard(" ");
    await waitFor(() => expect(active()).toBe("Added later"));
    await user.keyboard("{ArrowDown}{ArrowDown}");
    await waitFor(() => expect(active()).toMatch("Café settings"));
    rerender(<Palette onSelect={onSelect} items={items} />);
    await waitFor(() => expect(active()).toMatch("Café settings"));
    // Also when the query changes but its matches do not.
    await user.keyboard("{Backspace}c");
    await waitFor(() => expect(active()).toBe("New project"));
    await user.keyboard("a");
    await waitFor(() => expect(active()).toMatch("Café settings"));
    await user.keyboard("f");
    rerender(
      <Palette onSelect={onSelect} items={[{ value: "cafes", label: "Find cafés" }, ...items]} />,
    );
    await waitFor(() => expect(active()).toMatch("Café settings"));
    rerender(<Palette onSelect={onSelect} items={[...items].reverse()} />);
    await waitFor(() => expect(active()).toMatch("Café settings"));
    await user.keyboard("{Enter}");
    expect(onSelect).toHaveBeenCalledExactlyOnceWith(items[2]);
  });

  it("keeps the keyboard in the search field when anything else is pressed", async () => {
    const { user, input } = await openPalette();

    for (const role of ["dialog", "listbox", "status"]) {
      await user.click(screen.getByRole(role));
      expect(input).toHaveFocus();
    }
    // Selecting text with the mouse still works.
    expect(fireEvent.mouseDown(input)).toBe(true);
    await user.keyboard("cafe");
    expect(names()).toEqual(["Café settingsOpening hours and menu"]);
  });
});

it("labels contiguous groups, skips disabled commands across sections and drops empty headings", async () => {
  const { user, input } = await openPalette({
    items: [
      { value: "new", label: "New", group: "Actions" },
      { value: "delete", label: "Delete", group: "Actions", disabled: true },
      { value: "home", label: "Home", group: "Pages" },
      { value: "help", label: "Help", group: " " },
      { value: "edit", label: "Edit", group: "Actions" },
    ],
  });
  expect(screen.getAllByRole("group", { name: "Actions" })).toHaveLength(2);
  expect(screen.getByRole("group", { name: "Pages" })).toContainElement(
    screen.getByRole("option", { name: "Home" }),
  );
  expect(screen.getByRole("option", { name: "Help" }).closest('[role="group"]')).toBeNull();
  await user.keyboard("{ArrowDown}");
  await waitFor(() => expect(active()).toBe("Home"));
  await user.type(input, "Edit");
  expect(screen.queryByRole("group", { name: "Pages" })).toBeNull();
  expect(screen.getByRole("group", { name: "Actions" })).toHaveTextContent("Edit");
  await waitFor(() => expect(active()).toBe("Edit"));
});

it("pairs visible key caps with the shortcut on the option", async () => {
  await openPalette({
    items: [
      {
        value: "edit",
        label: "Edit",
        hint: { keys: ["⌘", "E"], label: "Command E", shortcut: "Meta+E" },
      },
    ],
  });
  const option = screen.getByRole("option", { name: /Edit.*Command E/ });
  expect(option).toHaveAttribute("aria-keyshortcuts", "Meta+E");
  expect(option.querySelector("kbd")).toHaveTextContent("⌘E");
});

it("announces pending results in place of empty text and keeps guidance out of the list", async () => {
  const { rerender, input, user } = await openPalette({
    loading: "Finding pages",
    footer: "Enter to choose",
  });
  expect(screen.getAllByRole("status")).toHaveLength(1);
  expect(screen.getByRole("status")).toHaveTextContent("Finding pages");
  expect(screen.getByRole("listbox")).not.toContainElement(screen.getByText("Enter to choose"));
  await user.type(input, "xyz");
  expect(screen.queryByText("No results")).toBeNull();
  rerender(<Palette />);
  expect(screen.getByRole("status")).toHaveTextContent("No results");
  expect(input).toHaveFocus();
});
