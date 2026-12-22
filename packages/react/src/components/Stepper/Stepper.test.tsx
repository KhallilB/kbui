import { render, screen } from "@testing-library/react";
import { createRef } from "react";
import { expect, test } from "vitest";
import { Link, type LinkProps, Stepper, type StepperStep } from "../../index";

const steps: readonly StepperStep[] = [
  { id: "account", label: "Account", href: "/account" },
  { id: "profile", label: "Profile" },
  { id: "review", label: "Review", href: "/review" },
];

const items = () => screen.getAllByRole("listitem");
const states = () => items().map((item) => item.getAttribute("data-state"));
const currents = (root: ParentNode) => [...root.querySelectorAll("[aria-current]")];

test("names an ordered list of steps and derives each state from the current id", () => {
  const ref = createRef<HTMLElement>();
  const { container } = render(
    <Stepper label="Sign up" steps={steps} current="profile" className="extra" ref={ref} />,
  );
  expect(screen.getByRole("navigation", { name: "Sign up" })).toBe(ref.current);
  expect(ref.current).toHaveClass("kb-stepper", "extra");
  expect(screen.getByRole("list").tagName).toBe("OL");
  expect(states()).toEqual(["complete", "current", "upcoming"]);
  expect(items().map((item) => item.querySelector(".kb-sr-only")?.textContent)).toEqual([
    "Completed",
    "Current step",
    "Not started",
  ]);
  expect(currents(container)).toHaveLength(1);
});

test("marks the current text step and leaves unlinked steps non-interactive", () => {
  const { container } = render(<Stepper label="Sign up" steps={steps} current="profile" />);
  const [current] = currents(container);
  expect(current?.tagName).toBe("SPAN");
  expect(current).toHaveAttribute("aria-current", "step");
  expect(current).toHaveTextContent("Profile");
  expect(current).not.toHaveAttribute("tabindex");
  expect(screen.queryByRole("button")).toBeNull();
  expect(screen.getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual([
    "/account",
    "/review",
  ]);
  expect(screen.getByRole("link", { name: "Account Completed" })).toHaveClass("kb-link");
});

test("renders linked steps through Link.Provider and puts aria-current on the link", () => {
  const Router = (props: LinkProps) => <a data-router="" {...props} />;
  const { container } = render(
    <Link.Provider component={Router}>
      <Stepper label="Sign up" steps={steps} current="review" />
    </Link.Provider>,
  );
  const link = screen.getByRole("link", { name: "Review Current step" });
  expect(link).toHaveAttribute("data-router");
  expect(link).toHaveAttribute("aria-current", "step");
  expect(currents(container)).toEqual([link]);
});

test("keeps one current step for an unknown id or repeated ids", () => {
  const { container, rerender } = render(
    <Stepper label="Sign up" steps={steps} current="missing" />,
  );
  expect(states()).toEqual(["current", "upcoming", "upcoming"]);
  expect(currents(container)).toHaveLength(1);
  rerender(
    <Stepper
      label="Sign up"
      steps={[
        { id: "a", label: "One" },
        { id: "a", label: "Two" },
      ]}
      current="a"
    />,
  );
  expect(states()).toEqual(["current", "upcoming"]);
  expect(currents(container)).toHaveLength(1);
  // Duplicate React keys would strand the first row here.
  rerender(<Stepper label="Sign up" steps={[{ id: "b", label: "Three" }]} current="b" />);
  expect(states()).toEqual(["current"]);
});

test("renders nothing without steps", () => {
  const { container } = render(<Stepper label="Sign up" steps={[]} current="account" />);
  expect(container).toBeEmptyDOMElement();
});

test("hides default and custom indicators from assistive technology", () => {
  const { container } = render(
    <Stepper
      label="Sign up"
      current="profile"
      steps={[
        { id: "account", label: "Account" },
        { id: "profile", label: "Profile", indicator: <svg data-testid="custom" /> },
        { id: "review", label: "Review", indicator: false },
      ]}
    />,
  );
  const indicators = [...container.querySelectorAll(".kb-stepper-indicator")];
  expect(indicators.map((node) => node.getAttribute("aria-hidden"))).toEqual([
    "true",
    "true",
    "true",
  ]);
  expect(indicators.map((node) => node.textContent)).toEqual(["1", "", "3"]);
  expect(indicators[1]).toContainElement(screen.getByTestId("custom"));
  // The tick stays mounted beside its number, so CSS can draw it when the step completes.
  const ticks = indicators.map((node) => node.querySelector(".kb-stepper-tick path"));
  expect(ticks.map((tick) => tick?.getAttribute("pathLength") ?? null)).toEqual(["1", null, "1"]);
});

test("accepts translated state labels", () => {
  render(
    <Stepper
      label="Inscription"
      steps={steps}
      current="profile"
      stateLabels={{ complete: "Terminé", current: "Étape actuelle" }}
    />,
  );
  expect(items().map((item) => item.querySelector(".kb-sr-only")?.textContent)).toEqual([
    "Terminé",
    "Étape actuelle",
    "Not started",
  ]);
});
