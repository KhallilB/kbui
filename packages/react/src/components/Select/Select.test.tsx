import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef, useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { Select } from "./Select";

const options = [
  { value: "review", label: "Needs review" },
  { value: "locked", label: "Unavailable", disabled: true },
  { value: "all", label: "All tasks" },
];
function Example() {
  const [value, setValue] = useState<string | null>(null);
  return (
    <Select
      label="Task status"
      value={value}
      onValueChange={setValue}
      options={options}
      placeholder="Choose status"
    />
  );
}
describe("Select", () => {
  it("selects enabled options, shows labels and restores trigger focus", async () => {
    render(<Example />);
    const trigger = screen.getByRole("combobox", { name: "Task status" });
    expect(trigger).toHaveTextContent("Choose status");
    await userEvent.click(trigger);
    const list = await screen.findByRole("listbox", { name: "Task status" });
    expect(within(list).getByRole("option", { name: "Unavailable" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    await userEvent.click(within(list).getByRole("option", { name: "All tasks" }));
    expect(trigger).toHaveTextContent("All tasks");
    expect(trigger).toHaveFocus();
  });
  it("associates helper/error text and forwards root ref", () => {
    const ref = createRef<HTMLDivElement>();
    render(
      <Select
        ref={ref}
        label="Class"
        value="review"
        options={options}
        onValueChange={() => {}}
        description="Choose one"
        error="Unavailable date"
      />,
    );
    const trigger = screen.getByRole("combobox");
    expect(ref.current).toContainElement(trigger);
    expect(trigger).toHaveAccessibleDescription("Choose one Unavailable date");
    expect(trigger).toHaveAttribute("aria-invalid", "true");

    render(
      <Select
        label="Grammar class"
        value="review"
        options={options}
        aria-invalid="grammar"
        onValueChange={() => {}}
      />,
    );
    const grammar = screen.getByRole("combobox", { name: "Grammar class" });
    expect(grammar).toHaveAttribute("aria-invalid", "grammar");
    expect(grammar.closest(".kb-select")).toHaveAttribute("data-invalid", "");
    expect(grammar.closest(".kb-select")).not.toHaveAttribute("aria-invalid");
  });
  it("disables an empty collection and explains unavailable choices", async () => {
    const change = vi.fn();
    render(<Select label="Empty" value={null} options={[]} onValueChange={change} />);
    const trigger = screen.getByRole("combobox");
    expect(trigger).toBeDisabled();
    expect(trigger).toHaveAccessibleDescription("No options available");
    expect(screen.getByText("No options available")).toBeVisible();
    await userEvent.click(trigger);
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(change).not.toHaveBeenCalled();
  });
  it("blocks disabled trigger", async () => {
    const change = vi.fn();
    render(
      <Select label="Locked" value={null} options={options} disabled onValueChange={change} />,
    );
    expect(screen.getByRole("combobox")).toBeDisabled();
    await userEvent.click(screen.getByRole("combobox"));
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(change).not.toHaveBeenCalled();
  });
});

it("serializes controlled values, accepts external updates and preserves read-only value", async () => {
  const change = vi.fn();
  const field = (value: string, readOnly = false, disabled = false) => (
    <form aria-label="Selection">
      <Select
        label="View"
        name="view"
        value={value}
        options={options}
        onValueChange={change}
        readOnly={readOnly}
        disabled={disabled}
      />
    </form>
  );
  const { rerender } = render(field("review"));
  const data = () => new FormData(screen.getByRole("form") as HTMLFormElement).get("view");
  expect(data()).toBe("review");
  rerender(field("all", true));
  expect(screen.getByRole("combobox")).toHaveTextContent("All tasks");
  expect(data()).toBe("all");
  await userEvent.click(screen.getByRole("combobox"));
  expect(change).not.toHaveBeenCalled();
  expect(data()).toBe("all");
  rerender(field("all", false, true));
  expect(data()).toBeNull();
});

it("combines caller helper IDs with component descriptions on the combobox", () => {
  render(
    <>
      <p id="consumer-help">Caller helper</p>
      <Select
        label="View"
        value={null}
        onValueChange={() => {}}
        options={options}
        description="Choose view"
        aria-describedby="consumer-help"
      />
    </>,
  );
  expect(screen.getByRole("combobox", { name: "View" })).toHaveAccessibleDescription(
    "Choose view Caller helper",
  );
});

it("lets outside actions receive focus when dismissing the popup", async () => {
  const action = vi.fn();
  render(
    <>
      <Select label="View" value={null} options={options} onValueChange={() => {}} />
      <button type="button" onClick={action}>
        Next action
      </button>
    </>,
  );
  const next = screen.getByRole("button", { name: "Next action" });
  await userEvent.click(screen.getByRole("combobox"));
  const list = await screen.findByRole("listbox", { name: "View" });
  await waitFor(() => expect(list.closest(".kb-select-popup")).toHaveFocus());
  await userEvent.click(next);
  expect(action).toHaveBeenCalledOnce();
  await waitFor(() => {
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(next).toHaveFocus();
  });
});

it("preserves page scrolling while choices are open", async () => {
  render(<Select label="View" value={null} options={options} onValueChange={() => {}} />);
  await userEvent.click(screen.getByRole("combobox"));
  expect(document.body.style.overflowY).not.toBe("hidden");
  expect(document.body.style.overflowX).not.toBe("hidden");
});

describe("Select surface state", () => {
  it("marks the root state and describes the trigger with its indicator", async () => {
    const onValueChange = vi.fn();
    const { container } = render(
      <Select
        label="View"
        value={null}
        options={options}
        onValueChange={onValueChange}
        description="Pick a queue"
        aria-invalid="grammar"
        surfaceState="committed"
        stateIndicator="Locked in"
      />,
    );
    expect(container.querySelector(".kb-select")).toHaveAttribute(
      "data-kb-surface-state",
      "committed",
    );
    const trigger = screen.getByRole("combobox", { name: "View" });
    expect(trigger).toHaveAttribute("aria-invalid", "grammar");
    expect(trigger).toHaveAccessibleDescription(expect.stringContaining("Locked in"));
    expect(trigger).toHaveAccessibleDescription(expect.stringContaining("Pick a queue"));
    expect(screen.getByText("Locked in")).toHaveAttribute("aria-hidden", "true");
    trigger.focus();
    await userEvent.keyboard("{ArrowDown}");
    await userEvent.click(await screen.findByRole("option", { name: "All tasks" }));
    expect(onValueChange).toHaveBeenCalledWith("all");
  });

  it("renders a custom value inside the trigger", () => {
    render(
      <Select
        label="View"
        value="review"
        options={options}
        onValueChange={() => {}}
        renderValue={(option) => <strong>{option.label}!</strong>}
      />,
    );
    expect(screen.getByRole("combobox", { name: "View" })).toContainElement(
      screen.getByText("Needs review!"),
    );
  });

  it("keeps the placeholder when a custom value has nothing selected", () => {
    render(
      <Select
        label="View"
        value={null}
        options={options}
        placeholder="Any queue"
        onValueChange={() => {}}
        renderValue={(option) => <strong>{option.label}!</strong>}
      />,
    );
    expect(screen.getByRole("combobox", { name: "View" })).toHaveTextContent("Any queue");
  });
});
