import { render } from "@testing-library/react";
import type { ReactElement } from "react";
import { describe, expect, test } from "vitest";
import {
  Avatar,
  Badge,
  Callout,
  Card,
  Code,
  CodeBlock,
  Collection,
  CollectionList,
  CollectionRow,
  Combobox,
  Container,
  Dashboard,
  DescriptionList,
  EmptyState,
  ErrorSummary,
  Fieldset,
  FileInput,
  Form,
  FormActions,
  FormSection,
  Gallery,
  Grid,
  Heading,
  Image,
  Inline,
  Input,
  MultiSelect,
  NumberField,
  PageHeader,
  Panel,
  Progress,
  ScrollArea,
  Select,
  Separator,
  Settings,
  Skeleton,
  Spinner,
  Split,
  Stack,
  Stat,
  StatsRow,
  Status,
  SupportingPane,
  Table,
  Text,
  Textarea,
  Thumbnail,
  TreeList,
} from "./index";

const options = [{ value: "a", label: "A" }];
const noop = () => {};

const wells: [string, string, () => ReactElement][] = [
  ["Input", ".kb-input-control", () => <Input label="L" />],
  ["Textarea", ".kb-textarea-control", () => <Textarea label="L" />],
  [
    "Select",
    ".kb-select-control",
    () => <Select label="L" value={null} options={options} onValueChange={noop} />,
  ],
  [
    "Combobox",
    ".kb-combobox-shell",
    () => <Combobox label="L" value={null} options={options} onValueChange={noop} />,
  ],
  [
    "MultiSelect",
    ".kb-multiselect-shell",
    () => <MultiSelect label="L" value={[]} options={options} onValueChange={noop} />,
  ],
  [
    "NumberField",
    ".kb-numberfield-group",
    () => <NumberField label="L" value={1} onValueChange={noop} />,
  ],
  [
    "FileInput (empty)",
    ".kb-fileinput-empty",
    () => <FileInput label="L" items={[]} onFiles={noop} onRemove={noop} />,
  ],
  [
    "FileInput (list)",
    ".kb-fileinput-list",
    () => (
      <FileInput label="L" items={[{ id: "a", name: "a.txt" }]} onFiles={noop} onRemove={noop} />
    ),
  ],
];

const containers: [string, () => ReactElement][] = [
  ["Fieldset", () => <Fieldset legend="L">Body</Fieldset>],
  ["Form", () => <Form header="H">Body</Form>],
  ["FormSection", () => <FormSection title="T">Body</FormSection>],
  ["FormActions", () => <FormActions>Body</FormActions>],
  ["ErrorSummary", () => <ErrorSummary title="T" items={[{ href: "#a", label: "Err" }]} />],
];

describe("form surfaces", () => {
  test.each(wells)("%s paints its field well as a recessed surface", (_, selector, element) => {
    const { container } = render(element());
    expect(container.querySelector(selector)).toHaveAttribute("data-kb-surface", "recessed");
  });

  test.each(containers)("%s stays a flat container without depth or resin", (_, element) => {
    const { container } = render(element());
    expect(container.querySelector("[data-kb-surface]")).toBeNull();
    expect(container.querySelector("[data-kb-resin-mode]")).toBeNull();
  });
});

const flatComponents: [string, () => ReactElement][] = [
  // Layout (9)
  ["Container", () => <Container>Body</Container>],
  ["Stack", () => <Stack>Body</Stack>],
  ["Inline", () => <Inline>Body</Inline>],
  ["Grid", () => <Grid>Body</Grid>],
  [
    "Split",
    () => (
      <Split>
        <div>A</div>
        <div>B</div>
      </Split>
    ),
  ],
  ["Separator", () => <Separator />],
  ["ScrollArea", () => <ScrollArea label="Scrollable content">Body</ScrollArea>],
  ["PageHeader", () => <PageHeader title="Title" />],
  ["SupportingPane", () => <SupportingPane aside={<div>P</div>}>M</SupportingPane>],
  // Data & Surfaces (12)
  ["Card", () => <Card>Body</Card>],
  ["Panel", () => <Panel title="Title">Body</Panel>],
  [
    "Table",
    () => (
      <Table>
        <thead>
          <tr>
            <th>Name</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Alpha</td>
          </tr>
        </tbody>
      </Table>
    ),
  ],
  [
    "CollectionList",
    () => (
      <CollectionList>
        <div>Item</div>
      </CollectionList>
    ),
  ],
  ["CollectionRow", () => <CollectionRow title="Row" />],
  [
    "DescriptionList",
    () => (
      <DescriptionList>
        <dt>Key</dt>
        <dd>Value</dd>
      </DescriptionList>
    ),
  ],
  ["TreeList", () => <TreeList items={[{ id: "1", label: "Root" }]} />],
  ["Stat", () => <Stat label="Total" value="42" />],
  [
    "StatsRow",
    () => (
      <StatsRow>
        <li>
          <Stat label="Total" value="42" />
        </li>
      </StatsRow>
    ),
  ],
  ["Dashboard", () => <Dashboard primary={<div>Primary</div>} />],
  ["Settings", () => <Settings header="General">Body</Settings>],
  // Typography & EmptyState (3)
  ["Heading", () => <Heading>Title</Heading>],
  ["Text", () => <Text>Body</Text>],
  ["EmptyState", () => <EmptyState title="Empty" />],
  // Media & Feedback (9)
  ["Avatar", () => <Avatar name="Ada Lovelace" />],
  ["Image", () => <Image src="" alt="Preview" />],
  ["Thumbnail", () => <Thumbnail src="" alt="Preview" title="Preview" />],
  ["Gallery", () => <Gallery>{<div>One</div>}</Gallery>],
  ["Badge", () => <Badge>New</Badge>],
  ["Status", () => <Status tone="success">Ready</Status>],
  ["Callout", () => <Callout title="Note">Details</Callout>],
  ["Skeleton", () => <Skeleton />],
  ["Spinner", () => <Spinner />],
];

const recessedContentWells: [string, string, () => ReactElement][] = [
  ["Code (inline)", ".kb-code", () => <Code>const x = 1</Code>],
  ["CodeBlock", ".kb-codeblock", () => <CodeBlock>{"const x = 1;"}</CodeBlock>],
  ["Progress track", ".kb-progress-track", () => <Progress label="Build" value={40} />],
];

describe("flat, recessed, and progress surfaces", () => {
  test.each(flatComponents)("%s stays flat with zero resin overhead", (_, element) => {
    const { container } = render(element());
    expect(container.querySelector("[data-kb-surface]")).toBeNull();
    expect(container.querySelector("[data-kb-resin-mode]")).toBeNull();
  });

  test("Collection shell and table stay flat while its embedded controls keep their surfaces", () => {
    const { container } = render(
      <Collection
        mode="client"
        label="Items"
        items={[{ id: "1", name: "Alpha" }]}
        getKey={(item) => item.id}
        getItemLabel={(item) => item.name}
        selectable={false}
        columns={[{ key: "name", header: "Name", cell: (item) => item.name }]}
      />,
    );
    expect(container.querySelector(".kb-collection")).not.toHaveAttribute("data-kb-surface");
    expect(container.querySelector(".kb-collection")).not.toHaveAttribute("data-kb-resin-mode");
    expect(
      container.querySelector("[data-kb-surface]:not(.kb-select-control):not(.kb-button)"),
    ).toBeNull();
  });

  test.each(recessedContentWells)(
    "%s renders as a recessed surface well",
    (_, selector, element) => {
      const { container } = render(element());
      expect(container.querySelector(selector)).toHaveAttribute("data-kb-surface", "recessed");
    },
  );

  test("Progress indicator mounts as a raised resin surface with CSS fallback", () => {
    const { container } = render(<Progress label="Build" value={60} />);
    const indicator = container.querySelector(".kb-progress-indicator");
    expect(indicator).toHaveAttribute("data-kb-surface", "raised");
    expect(indicator).toHaveAttribute("data-kb-resin-mode", "css");
  });
});
