import { fireEvent, render, within } from "@testing-library/react";
import type { ReactElement } from "react";
import { describe, expect, test } from "vitest";
import {
  Avatar,
  Button,
  Callout,
  Checkbox,
  Code,
  CodeBlock,
  Collection,
  CollectionList,
  CollectionRow,
  Combobox,
  CommandPalette,
  ConfirmAction,
  CopyableText,
  Dashboard,
  Dialog,
  EmptyState,
  ErrorSummary,
  Fieldset,
  FileInput,
  FilterChip,
  Form,
  FormSection,
  Gallery,
  Image,
  Input,
  Kbd,
  Link,
  MultiSelect,
  NumberField,
  PageHeader,
  Popover,
  Progress,
  RadioGroup,
  ScrollArea,
  Select,
  Settings,
  Skeleton,
  Spinner,
  Split,
  Stat,
  StatsRow,
  Status,
  Stepper,
  SupportingPane,
  Switch,
  Table,
  Tabs,
  Textarea,
  Thumbnail,
  Toast,
  ToggleButton,
  ToggleGroup,
  Toolbar,
  TreeList,
} from "./index";

const every = new Proxy({} as Record<string, string>, {
  get: (_, key) => (typeof key === "string" ? `slot-${key}` : undefined),
  has: () => true,
});
const camel = (part: string) => part.replace(/-(\w)/g, (_, c: string) => c.toUpperCase());

function expectSlots(host: HTMLElement, name: string, slots: string) {
  const prefix = `kb-${name}-`;
  const missing = new Set(slots.split(" "));
  for (const part of host.querySelectorAll(`[class*="${prefix}"]`)) {
    for (const cls of part.classList) {
      if (!cls.startsWith(prefix)) continue;
      const slot = cls.slice(prefix.length);
      missing.delete(slot);
      expect(part, cls).toHaveClass(`slot-${camel(slot)}`);
    }
  }
  expect([...missing], `missing ${name} slots`).toEqual([]);
}

const multiSelectSlots =
  "label shell chips chip chip-label chip-remove input actions clear trigger description error positioner popup list option option-indicator option-label empty";
const codeBlockSlots =
  "header meta title language actions toggle action-label copy feedback viewport pre content line line-number line-text";

const cases: [string, string, () => ReactElement][] = [
  ["kbd", "key", () => <Kbd keys={["K"]} classNames={every} />],
  [
    "stepper",
    "list item step indicator number tick label",
    () => (
      <Stepper
        label="Progress"
        current="a"
        steps={[{ id: "a", label: "Account" }]}
        classNames={every}
      />
    ),
  ],
  [
    "filterchip",
    "select indicator icon label remove",
    () => (
      <FilterChip
        icon="★"
        label="Active"
        selected
        onSelectedChange={() => {}}
        onRemove={() => {}}
        classNames={every}
      />
    ),
  ],
  [
    "treelist",
    "item trigger label branch",
    () => (
      <TreeList
        items={[{ id: "parent", label: "Parent", children: [{ id: "leaf", label: "Leaf" }] }]}
        defaultExpandedIds={["parent"]}
        classNames={every}
      />
    ),
  ],
  [
    "gallery",
    "header filters items item",
    () => (
      <Gallery header="H" filters="F" classNames={every}>
        <Gallery.Item className="slot-item">Item</Gallery.Item>
      </Gallery>
    ),
  ],
  [
    "supportingpane",
    "main aside",
    () => (
      <SupportingPane aside="A" asideLabel="A" classNames={every}>
        Main
      </SupportingPane>
    ),
  ],
  [
    "tabs",
    "list tab tab-icon tab-label tab-badge indicator panel",
    () => (
      <Tabs defaultValue="a" classNames={every}>
        <Tabs.List aria-label="Tabs">
          <Tabs.Tab value="a" icon={<svg />} badge="1">
            A
          </Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="a">Panel</Tabs.Panel>
      </Tabs>
    ),
  ],
  ["image", "fallback image", () => <Image src="/a.jpg" alt="Photo" classNames={every} />],
  ["avatar", "media initials", () => <Avatar name="Maya Chen" classNames={every} />],
  [
    "thumbnail",
    "media caption title description",
    () => <Thumbnail alt="Photo" caption="Study" description="JPG" classNames={every} />,
  ],
  [
    "collection",
    "toolbar filters bulk status viewport table caption head row cell pagination",
    () => (
      <Collection
        items={[{ id: "a" }]}
        getKey={(item) => item.id}
        getItemLabel={(item) => item.id}
        label="Records"
        columns={[{ key: "id", header: "ID", cell: (item) => item.id }]}
        classNames={every}
      />
    ),
  ],
  [
    "dashboard",
    "header metrics panels primary secondary",
    () => <Dashboard header="H" metrics="M" primary="P" secondary="S" classNames={every} />,
  ],
  [
    "copyabletext",
    "value code highlight actions copy feedback",
    () => <CopyableText value="const count = 42;" highlight="count" classNames={every} />,
  ],
  [
    "copyabletext",
    "value highlight link actions copy feedback",
    () => (
      <CopyableText
        value="Request https://example.com"
        highlight="Request"
        linkify
        classNames={every}
      />
    ),
  ],
  [
    "copyabletext",
    "label value actions toggle copy feedback",
    () => <CopyableText label="Request" value="id_123" truncate classNames={every} />,
  ],
  [
    "code",
    codeBlockSlots,
    () => (
      <CodeBlock title="Source" language="ts" lineNumbers collapsible classNames={every}>
        {"const value = 1;"}
      </CodeBlock>
    ),
  ],
  [
    "input",
    "label shell start control end state-indicator description error",
    () => (
      <Input
        label="L"
        description="d"
        error="e"
        startContent="s"
        endContent="x"
        stateIndicator="i"
        classNames={every}
      />
    ),
  ],
  [
    "textarea",
    "label control description error",
    () => <Textarea label="L" description="d" error="e" classNames={every} />,
  ],
  [
    "fieldset",
    "legend description fields error",
    () => (
      <Fieldset legend="L" description="d" error="e" classNames={every}>
        Child
      </Fieldset>
    ),
  ],
  [
    "formsection",
    "header title description body fields error actions",
    () => (
      <FormSection
        title="T"
        description="d"
        error="e"
        actions={<button type="submit">S</button>}
        classNames={every}
      >
        Child
      </FormSection>
    ),
  ],
  [
    "form",
    "header body actions",
    () => (
      <Form header="H" actions={<button type="submit">S</button>} classNames={every}>
        Body
      </Form>
    ),
  ],
  [
    "settings",
    "header sections",
    () => (
      <Settings header="H" classNames={every}>
        Body
      </Settings>
    ),
  ],
  [
    "errorsummary",
    "title description list item link",
    () => (
      <ErrorSummary
        title="T"
        description="d"
        items={[{ href: "#a", label: "Err" }]}
        classNames={every}
      />
    ),
  ],
  [
    "checkbox",
    "control mark tick mixed label description error",
    () => (
      <Checkbox
        label="L"
        description="d"
        error="e"
        checked={false}
        onCheckedChange={() => {}}
        classNames={every}
      />
    ),
  ],
  [
    "switch",
    "field target control track thumb off on label description error",
    () => (
      <Switch
        label="L"
        description="d"
        error="e"
        checked={false}
        onCheckedChange={() => {}}
        classNames={every}
      />
    ),
  ],
  [
    "select",
    "label control state-indicator icon description error",
    () => (
      <Select
        label="L"
        description="d"
        error="e"
        value={null}
        options={[{ value: "a", label: "A" }]}
        onValueChange={() => {}}
        stateIndicator="i"
        classNames={every}
      />
    ),
  ],
  [
    "collectionrow",
    "layout leading content title description aside metadata actions",
    () => (
      <CollectionList>
        <CollectionRow
          title="Name"
          description="Details"
          leading={<span>Icon</span>}
          metadata="Status"
          actions={<button type="button">Edit</button>}
          classNames={every}
        />
      </CollectionList>
    ),
  ],
  [
    "table",
    "columnheader sort-button sort-icon",
    () => (
      <table>
        <thead>
          <tr>
            <Table.ColumnHeader
              className={every.columnheader}
              classNames={every}
              onSortChange={() => {}}
            >
              Name
            </Table.ColumnHeader>
          </tr>
        </thead>
      </table>
    ),
  ],
  [
    "combobox",
    "label shell input actions clear trigger description error positioner popup list option option-indicator option-label empty",
    () => (
      <Combobox
        label="L"
        description="d"
        error="e"
        value="a"
        defaultOpen
        options={[{ value: "a", label: "A" }]}
        onValueChange={() => {}}
        classNames={every}
      />
    ),
  ],
  [
    "multiselect",
    multiSelectSlots,
    () => (
      <Combobox
        multiple
        label="L"
        description="d"
        error="e"
        value={["a"]}
        defaultOpen
        options={[{ value: "a", label: "A" }]}
        onValueChange={() => {}}
        classNames={every}
      />
    ),
  ],
  [
    "multiselect",
    multiSelectSlots,
    () => (
      <MultiSelect
        label="L"
        description="d"
        error="e"
        value={["a"]}
        defaultOpen
        options={[{ value: "a", label: "A" }]}
        onValueChange={() => {}}
        classNames={every}
      />
    ),
  ],
  [
    "radiogroup",
    "label options item control indicator content description error",
    () => (
      <RadioGroup
        label="L"
        description="d"
        error="e"
        value="a"
        onValueChange={() => {}}
        classNames={every}
      >
        <RadioGroup.Item value="a" classNames={every}>
          A
        </RadioGroup.Item>
      </RadioGroup>
    ),
  ],
  [
    "numberfield",
    "label editor group decrement input state-indicator increment description error",
    () => (
      <NumberField
        label="L"
        description="d"
        error="e"
        value={0}
        onValueChange={() => {}}
        stateIndicator="i"
        classNames={every}
      />
    ),
  ],
  [
    "fileinput",
    "label native trigger description error list item content name metadata remove",
    () => (
      <FileInput
        label="L"
        description="d"
        error="e"
        items={[{ id: "a", name: "a.txt", description: "1 KB" }]}
        onFiles={() => {}}
        onRemove={() => {}}
        classNames={every}
      />
    ),
  ],
  [
    "callout",
    "icon content title body actions",
    () => (
      <Callout
        title="T"
        icon={<svg />}
        actions={<button type="button">A</button>}
        classNames={every}
      >
        Body
      </Callout>
    ),
  ],
  [
    "emptystate",
    "icon header eyebrow title description body actions footer",
    () => (
      <EmptyState
        icon={<svg />}
        eyebrow="E"
        title="T"
        description="D"
        actions={<button type="button">A</button>}
        footer="F"
        classNames={every}
      >
        Body
      </EmptyState>
    ),
  ],
  [
    "pageheader",
    "navigation main heading eyebrow headline title meta description actions body",
    () => (
      <PageHeader
        navigation={<a href="/">N</a>}
        eyebrow="E"
        title="T"
        meta="M"
        description="D"
        actions={<button type="button">A</button>}
        classNames={every}
      >
        Body
      </PageHeader>
    ),
  ],
  [
    "statsrow",
    "item trend change glyph context link",
    () => (
      <StatsRow>
        <StatsRow.Item
          className="slot-item"
          label="L"
          value="V"
          change="+1"
          trend="up"
          context="C"
          link={<a href="/">K</a>}
          classNames={every}
        />
      </StatsRow>
    ),
  ],
  [
    "spinner",
    "icon track arc label core dot bar",
    () => (
      <div>
        <Spinner label="Loading" showLabel variant="ring" classNames={every} />
        <Spinner label="Orbit" showLabel variant="orbit" classNames={every} />
        <Spinner label="Dots" showLabel variant="dots" classNames={every} />
        <Spinner label="Bars" showLabel variant="bars" classNames={every} />
      </div>
    ),
  ],
  ["skeleton", "line", () => <Skeleton lines={2} classNames={every} />],
  [
    "toast",
    "content title description action close",
    () => (
      <Toast.Provider timeout={0}>
        <Toast
          toast={{ id: "slots", title: "T", description: "D", actionProps: { children: "Undo" } }}
          classNames={every}
        />
      </Toast.Provider>
    ),
  ],
  [
    "progress",
    "head label value track indicator",
    () => <Progress label="L" value={50} classNames={every} />,
  ],
  ["stat", "label value", () => <Stat label="L" value="1" classNames={every} />],
  [
    "status",
    "icon text",
    () => (
      <Status icon={<svg />} classNames={every}>
        Ok
      </Status>
    ),
  ],
  [
    "scrollarea",
    "viewport",
    () => (
      <ScrollArea label="L" classNames={every}>
        Body
      </ScrollArea>
    ),
  ],
  [
    "split",
    "track",
    () => (
      <Split classNames={every}>
        <div>A</div>
        <div>B</div>
      </Split>
    ),
  ],
  [
    "code",
    codeBlockSlots,
    () => (
      <Code
        block
        title="app.tsx"
        language="tsx"
        copyable
        collapsible
        lineNumbers
        highlightLines={[1]}
        classNames={every}
      >
        {"const x = 1;"}
      </Code>
    ),
  ],
  [
    "code",
    "header meta language actions copy action-label feedback viewport pre content line line-text line-sign",
    () => (
      <Code language="diff" classNames={every}>
        {"-a"}
      </Code>
    ),
  ],
];

describe("classNames", () => {
  test.each(cases)("%s forwards classes to the expected slots", (name, slots, element) => {
    const { container } = render(element());
    expectSlots(container, name, slots);
  });

  test("dialog content passes classNames to its backdrop", () => {
    const host = document.createElement("div");
    document.body.append(host);
    render(
      <Dialog defaultOpen>
        <Dialog.Content title="T" container={host} classNames={every}>
          Body
        </Dialog.Content>
      </Dialog>,
    );
    expect(host.querySelector(".kb-dialog-backdrop")).toHaveClass("slot-backdrop");
    host.remove();
  });
  test("command palette passes classNames to its portaled parts", () => {
    const host = document.createElement("div");
    document.body.append(host);
    const view = render(
      <CommandPalette
        defaultOpen
        container={host}
        items={[
          {
            value: "a",
            label: "A",
            description: "d",
            icon: "i",
            group: "Test",
            hint: { keys: ["F2"], shortcut: "F2" },
          },
        ]}
        footer="Guide"
        onSelect={() => {}}
        classNames={every}
      />,
    );
    expectSlots(
      host,
      "commandpalette",
      "field input list group heading item icon label description hint empty footer",
    );
    expect(host.querySelector(".kb-dialog-backdrop")).toHaveClass("slot-backdrop");
    view.unmount();
    host.remove();
  });
  test("confirm action passes classNames to its portaled parts", async () => {
    const host = document.createElement("div");
    document.body.append(host);
    const view = render(
      <ConfirmAction
        defaultOpen
        title="Delete?"
        details="Gone for good."
        container={host}
        classNames={every}
        onConfirm={() => {
          throw new Error("x");
        }}
      >
        Delete
      </ConfirmAction>,
    );
    fireEvent.click(within(host).getByRole("button", { name: "Delete" }));
    await within(host).findByRole("alert");
    expect(host.querySelector(".kb-confirmaction")).toHaveClass("slot-popup");
    expect(host.querySelector(".kb-dialog-backdrop")).toHaveClass("slot-backdrop");
    expectSlots(host, "confirmaction", "details error");
    view.unmount();
    host.remove();
  });
  test("popover content passes classNames to its positioner", () => {
    const host = document.createElement("div");
    document.body.append(host);
    const view = render(
      <Popover defaultOpen>
        <Popover.Trigger>Options</Popover.Trigger>
        <Popover.Content title="Options" container={host} classNames={every} />
      </Popover>,
    );
    expect(host.querySelector(".kb-popover-positioner")).toHaveClass("slot-positioner");
    view.unmount();
    host.remove();
  });
});

test("exposes tactile surface roles while preserving trigger classes", () => {
  const { container, getByRole } = render(
    <>
      <Button className="custom" data-kb-surface="ghost">
        Save
      </Button>
      <Button variant="secondary">Preview</Button>
      <ConfirmAction title="Delete this?" onConfirm={() => {}}>
        Delete
      </ConfirmAction>
      <ToggleGroup aria-label="Formatting">
        <ToggleButton value="bold">Bold</ToggleButton>
      </ToggleGroup>
      <FilterChip label="Open" selected onSelectedChange={() => {}} />
      <CopyableText value="example" />
      <Link href="/help">Help in prose</Link>
      <Link href="/docs" appearance="standalone">
        Docs
      </Link>
      <Toolbar aria-label="Actions">
        <Toolbar.Button>Cancel</Toolbar.Button>
      </Toolbar>
    </>,
  );
  expect(getByRole("button", { name: "Save" })).toHaveClass("custom");
  expect(getByRole("button", { name: "Save" })).toHaveAttribute("data-kb-surface", "raised");
  expect(getByRole("button", { name: "Preview" })).toHaveAttribute("data-kb-surface", "flush");
  expect(getByRole("button", { name: "Delete" })).toHaveAttribute("data-kb-surface", "raised");
  expect(getByRole("group", { name: "Formatting" })).toHaveAttribute("data-kb-surface", "recessed");
  const toggle = getByRole("button", { name: "Bold" });
  expect(toggle).toHaveAttribute("data-kb-surface", "flush");
  fireEvent.click(toggle);
  expect(toggle).toHaveAttribute("data-kb-surface", "raised");
  expect(getByRole("button", { name: "Open", pressed: true })).toHaveAttribute(
    "data-kb-surface",
    "raised",
  );
  expect(container.querySelector(".kb-copyabletext")).toHaveAttribute(
    "data-kb-surface",
    "recessed",
  );
  expect(getByRole("button", { name: "Copy" })).toHaveAttribute("data-kb-surface", "ghost");
  expect(getByRole("link", { name: "Help in prose" })).not.toHaveAttribute("data-kb-surface");
  expect(getByRole("link", { name: "Docs" })).toHaveAttribute("data-kb-surface", "ghost");
  expect(getByRole("toolbar", { name: "Actions" })).toHaveAttribute("data-kb-surface", "recessed");
  expect(getByRole("button", { name: "Cancel" })).toHaveAttribute("data-kb-surface", "ghost");
});
