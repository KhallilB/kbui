import { render } from "@testing-library/react";
import type { ReactElement } from "react";
import { describe, expect, test } from "vitest";
import {
  Combobox,
  ErrorSummary,
  Fieldset,
  FileInput,
  Form,
  FormActions,
  FormSection,
  Input,
  MultiSelect,
  NumberField,
  Select,
  Textarea,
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
