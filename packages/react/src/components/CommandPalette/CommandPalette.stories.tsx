import type { Meta, StoryObj } from "@storybook/react-vite";
import { useLayoutEffect, useState } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { settleTransitions } from "../../protocol/story-transitions";
import { Button } from "../Button/Button";
import { Stack } from "../Stack/Stack";
import { Text } from "../Text/Text";
import {
  CommandPalette,
  type CommandPaletteItem,
  type CommandPaletteProps,
} from "./CommandPalette";

const items: CommandPaletteItem[] = [
  { value: "overview", label: "Go to overview" },
  { value: "tasks", label: "Go to tasks" },
  { value: "calendar", label: "Go to calendar" },
  { value: "new-task", label: "Create a task", keywords: ["add", "todo"] },
  { value: "invite", label: "Invite a teammate", keywords: ["member", "share"] },
  { value: "export", label: "Export project data", keywords: ["download", "csv"] },
];

const icon = (path: string) => (
  <svg
    aria-hidden="true"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d={path} />
  </svg>
);

const detailed: CommandPaletteItem[] = [
  {
    value: "overview",
    label: "Overview",
    description: "Progress and recent activity for Website refresh",
    icon: icon("M4 11 12 4l8 7v9H4z"),
  },
  {
    value: "new-task",
    label: "Create a task",
    description: "Add work to the current milestone",
    icon: icon("M12 5v14M5 12h14"),
    keywords: ["add", "todo"],
  },
  {
    value: "invite",
    label: "Invite a teammate",
    description: "Send a link that expires in seven days",
    icon: icon("M10 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 8a7 7 0 0 1 14 0M19 8v6M16 11h6"),
  },
  {
    value: "release",
    label: "Review the release checklist before the autumn launch of the new public website",
    description: "Twelve steps, four still open",
    icon: icon("m5 12 5 5L19 7"),
  },
  { value: "settings", label: "Project settings", icon: icon("M4 7h16M4 12h16M4 17h10") },
];

function Demo(props: CommandPaletteProps) {
  const [chosen, setChosen] = useState("");
  const [open, setOpen] = useState(false);
  function choose(item: CommandPaletteItem) {
    setChosen(item.label);
    props.onSelect(item);
  }
  return (
    <Stack
      gap="md"
      align="start"
      onKeyDown={(event) => {
        if (
          !open ||
          !event.altKey ||
          event.code !== "KeyN" ||
          event.ctrlKey ||
          event.metaKey ||
          event.shiftKey ||
          event.repeat
        )
          return;
        const create = props.items.find(
          (item) => item.hint?.shortcut === "Alt+N" && !item.disabled,
        );
        if (!create) return;
        event.preventDefault();
        choose(create);
        setOpen(false);
      }}
    >
      <CommandPalette
        {...props}
        trigger={<Button>Search project</Button>}
        open={open}
        onOpenChange={setOpen}
        onSelect={choose}
      />
      <Text role="status">{chosen ? `Chose: ${chosen}` : "Nothing chosen yet."}</Text>
    </Stack>
  );
}

const meta = {
  title: "Components/CommandPalette",
  component: CommandPalette,
  tags: ["autodocs"],
  args: { items, onSelect: () => {} },
  render: (args) => <Demo {...args} />,
} satisfies Meta<typeof CommandPalette>;

export default meta;
type Story = StoryObj<typeof meta>;

async function openPalette(canvasElement: HTMLElement) {
  const opener = within(canvasElement).getByRole("button", { name: "Search project" });
  await userEvent.click(opener);
  const body = within(canvasElement.ownerDocument.body);
  const input = await body.findByRole("combobox");
  await settleTransitions(body.getByRole("dialog"));
  await waitFor(() => expect(input).toHaveFocus());
  return { body, input, opener };
}

function activeOption(input: HTMLElement) {
  const id = input.getAttribute("aria-activedescendant");
  return id ? input.ownerDocument.getElementById(id) : null;
}

const expectActive = (input: HTMLElement, name: string) =>
  waitFor(() => expect(activeOption(input)).toHaveTextContent(name));

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const { body, input } = await openPalette(canvasElement);
    await expectActive(input, "Go to overview");
    const dialog = body.getByRole("dialog");
    await Promise.all(dialog.getAnimations().map((animation) => animation.finished));
    // The field is all input, so pressing its edge places the caret.
    const field = input.parentElement?.getBoundingClientRect() ?? new DOMRect();
    for (const x of [field.left + 4, field.right - 4]) {
      await expect(document.elementFromPoint(x, field.top + 4)).toBe(input);
    }
  },
};

export const DescriptionsAndIcons: Story = {
  args: { items: detailed },
  play: async ({ canvasElement }) => {
    const { body, input } = await openPalette(canvasElement);
    await userEvent.keyboard("{ArrowDown}");
    await expectActive(input, "Create a task");
    // Muted text keeps its contrast only on a plain, opaque panel.
    const dialog = getComputedStyle(body.getByRole("dialog"));
    await expect(dialog.backgroundColor).toMatch(/^rgb\(/);
    await expect(dialog.backgroundImage).toBe("none");
    await expect(dialog.backdropFilter).toBe("none");
  },
};

export const CustomFilter: Story = {
  args: {
    label: "Jump to a page",
    placeholder: "Type the start of a page name",
    items: items.slice(0, 3),
    filter: (item, query) => item.value.startsWith(query.trim().toLowerCase()),
  },
  play: async ({ canvasElement }) => {
    const { body } = await openPalette(canvasElement);
    await userEvent.keyboard("ta");
    await expect(body.getAllByRole("option")).toHaveLength(1);
  },
};

export const Empty: Story = {
  args: { emptyMessage: "No page or action matches. Try a shorter word." },
  play: async ({ canvasElement }) => {
    const { body, input } = await openPalette(canvasElement);
    await userEvent.keyboard("zebra{Enter}");
    await waitFor(() => expect(body.getByRole("dialog")).toBeVisible());
    await waitFor(() => expect(body.getByText(/No page or action matches/)).toBeVisible());
    await expect(input).not.toHaveAttribute("aria-activedescendant");
  },
};

export const LongList: Story = {
  args: {
    items: Array.from({ length: 40 }, (_, i) => ({
      value: `task-${i + 1}`,
      label: `Open task ${i + 1}`,
    })),
  },
  play: async ({ canvasElement }) => {
    const { body, input } = await openPalette(canvasElement);
    const list = body.getByRole("listbox");
    const inView = () => {
      const option = activeOption(input);
      if (!option) return false;
      const a = option.getBoundingClientRect();
      const b = list.getBoundingClientRect();
      return a.top >= b.top - 1 && a.bottom <= b.bottom + 1;
    };
    await expectActive(input, "Open task 1");
    await userEvent.keyboard("{End}");
    await expectActive(input, "Open task 40");
    await waitFor(() => expect(inView()).toBe(true));
    await userEvent.keyboard("{Home}{ArrowUp}{ArrowUp}");
    await expectActive(input, "Open task 39");
    await waitFor(() => expect(inView()).toBe(true));
    // Past the enter animation, so only a reflow could move the field.
    const dialog = body.getByRole("dialog");
    await Promise.all(dialog.getAnimations().map((animation) => animation.finished));
    const top = input.getBoundingClientRect().top;
    await userEvent.keyboard("7");
    await expectActive(input, "Open task 7");
    // The field stays put while results shrink.
    await expect(input.getBoundingClientRect().top).toBeCloseTo(top, 0);
  },
};

function GrowingDemo(props: CommandPaletteProps) {
  const [count, setCount] = useState(30);
  return (
    <>
      <Demo {...props} items={props.items.slice(40 - count)} />
      <Button onClick={() => setCount(40)}>Load earlier tasks</Button>
    </>
  );
}

export const LoadingMore: Story = {
  tags: ["!dev", "!autodocs"],
  args: LongList.args ?? {},
  render: (args) => <GrowingDemo {...args} />,
  play: async ({ canvasElement }) => {
    const { body, input } = await openPalette(canvasElement);
    const more = within(canvasElement).getByText("Load earlier tasks");
    const list = body.getByRole("listbox");
    await expectActive(input, "Open task 11");
    // Base UI scrolls by itself once a key was used.
    await userEvent.keyboard("{ArrowDown}");
    await expectActive(input, "Open task 12");
    // Someone browsing away from the active row is left where they are.
    list.scrollTop = 700;
    await new Promise((resolve) => list.addEventListener("scrollend", resolve, { once: true }));
    more.click();
    await waitFor(() => expect(body.getAllByRole("option")).toHaveLength(40));
    await expectActive(input, "Open task 12");
    // Base UI may scroll one frame after the options change.
    const nextFrame = () => new Promise(requestAnimationFrame);
    await nextFrame();
    await waitFor(async () => {
      const top = list.scrollTop;
      await nextFrame();
      expect(list.scrollTop).toBe(top);
      expect(top).toBeGreaterThanOrEqual(700);
    });
  },
};

export const DisabledItems: Story = {
  args: {
    items: [
      { value: "publish", label: "Publish site", description: "Needs approval", disabled: true },
      { value: "preview", label: "Preview draft" },
      { value: "archive", label: "Archive project", disabled: true },
      { value: "rename", label: "Rename project" },
    ],
  },
  play: async ({ canvasElement }) => {
    const { body, input } = await openPalette(canvasElement);
    await expectActive(input, "Preview draft");
    await userEvent.keyboard("{ArrowDown}");
    await expectActive(input, "Rename project");
    await userEvent.click(body.getByRole("option", { name: /Publish site/ }));
    await waitFor(() => expect(body.getByRole("dialog")).toBeVisible());
    await expect(input).toHaveFocus();
  },
};

export const KeyboardInteraction: Story = {
  play: async ({ canvasElement }) => {
    const { body, input, opener } = await openPalette(canvasElement);
    await userEvent.keyboard("{End}");
    await expectActive(input, "Export project data");
    const selectToStart = new KeyboardEvent("keydown", {
      key: "Home",
      shiftKey: true,
      bubbles: true,
      cancelable: true,
    });
    await expect(input.dispatchEvent(selectToStart)).toBe(true);
    await expectActive(input, "Export project data");
    await userEvent.keyboard("{Home}{ArrowDown}");
    await expectActive(input, "Go to tasks");
    await expect(input).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    await expect(within(canvasElement).getByRole("status")).toHaveTextContent("Chose: Go to tasks");
    await settleTransitions(body.queryByRole("dialog"));
    await waitFor(() => expect(body.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(opener).toHaveFocus());
  },
};

export const EscapeReturnsFocus: Story = {
  play: async ({ canvasElement }) => {
    const { body, opener } = await openPalette(canvasElement);
    await userEvent.keyboard("task{Escape}");
    await settleTransitions(body.queryByRole("dialog"));
    await waitFor(() => expect(body.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(opener).toHaveFocus());
  },
};

function ShortcutDemo(props: CommandPaletteProps) {
  const [open, setOpen] = useState(false);
  // Catalog snippets already import useEffect, so this demo uses the layout variant.
  useLayoutEffect(() => {
    const toggle = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "k" || !(event.metaKey || event.ctrlKey)) return;
      event.preventDefault();
      if (!event.repeat) setOpen((value) => !value);
    };
    document.addEventListener("keydown", toggle);
    return () => document.removeEventListener("keydown", toggle);
  }, []);
  return (
    <Stack gap="md" align="start">
      <Text>Press Ctrl+K or ⌘K to search.</Text>
      <Button variant="ghost">Edit project name</Button>
      <CommandPalette {...props} open={open} onOpenChange={setOpen} />
    </Stack>
  );
}

export const ControlledWithShortcut: Story = {
  render: (args) => <ShortcutDemo {...args} />,
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    const focused = body.getByRole("button", { name: "Edit project name" });
    focused.focus();
    await userEvent.keyboard("{Control>}k{/Control}");
    await waitFor(() => expect(body.getByRole("combobox")).toHaveFocus());
    // Reopening while it still fades out starts from the first item again.
    await userEvent.keyboard("{End}");
    await expectActive(body.getByRole("combobox"), "Export project data");
    await userEvent.keyboard("{Escape}");
    // Reduced motion has no fade, so the dialog may already be gone.
    await waitFor(() => expect(body.queryByRole("dialog")?.hasAttribute("data-open")).toBeFalsy());
    await userEvent.keyboard("{Control>}k{/Control}");
    await waitFor(() => expect(body.getByRole("combobox")).toHaveFocus());
    await expectActive(body.getByRole("combobox"), "Go to overview");
    await userEvent.keyboard("{Escape}");
    await settleTransitions(body.queryByRole("dialog"));
    await waitFor(() => expect(body.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(focused).toHaveFocus());
  },
};

export const Grouped: Story = {
  args: {
    items: [
      { value: "tasks", label: "Tasks", group: "Pages" },
      { value: "calendar", label: "Calendar", group: "Pages" },
      {
        value: "create",
        label: "Create a task",
        description: "Add work to this milestone",
        group: "Actions",
        hint: { keys: ["Alt", "N"], shortcut: "Alt+N" },
      },
      { value: "invite", label: "Invite a teammate", group: "Actions" },
    ],
    footer: "Use the arrow keys to move and Enter to choose.",
  },
  play: async ({ canvasElement }) => {
    const { input } = await openPalette(canvasElement);
    await userEvent.keyboard("{ArrowDown}{ArrowDown}");
    await expectActive(input, "Create a task");
    await userEvent.keyboard("{Home}{Alt>}n{/Alt}");
    await within(canvasElement).findByText("Chose: Create a task");
  },
};

export const Loading: Story = {
  args: { items: [], loading: "Loading project actions" },
  play: async ({ canvasElement }) => {
    const { body } = await openPalette(canvasElement);
    await waitFor(() => expect(body.getByText("Loading project actions")).toBeVisible());
  },
};
