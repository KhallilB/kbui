import type { Meta, StoryObj } from "@storybook/react-vite";
import * as React from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { Button } from "../Button/Button";
import { Panel } from "../Panel/Panel";
import { Stack } from "../Stack/Stack";
import { Status } from "../Status/Status";
import { Text } from "../Text/Text";
import { ScrollArea } from "./ScrollArea";

const lines = Array.from({ length: 40 }, (_, i) => `line ${i + 1}: compiling package ${i % 7}`);

const meta = {
  title: "Components/ScrollArea",
  component: ScrollArea,
  tags: ["autodocs"],
  args: {
    label: "Output",
    maxHeight: "12rem",
    children: (
      <pre style={{ margin: 0, fontFamily: "var(--kb-font-mono)", fontSize: 12 }}>
        {lines.join("\n")}
      </pre>
    ),
  },
} satisfies Meta<typeof ScrollArea>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: (args) => (
    <div style={{ width: "100%" }}>
      <ScrollArea {...args} />
    </div>
  ),
};

function LiveLog() {
  const root = React.useRef<HTMLDivElement>(null);
  const [rows, setRows] = React.useState(lines);
  const [stuck, setStuck] = React.useState(true);

  function append() {
    setRows((current) => [...current, `line ${current.length + 1}: done`]);
  }
  function jumpToLatest() {
    const region = root.current?.querySelector<HTMLElement>('[role="region"]');
    if (!region) return;
    region.scrollTop = region.scrollHeight;
    region.focus({ preventScroll: true });
  }

  return (
    <div style={{ width: "100%", display: "grid", gap: 8, justifyItems: "start" }}>
      <ScrollArea
        ref={root}
        label="Live log"
        maxHeight="12rem"
        stickToBottom
        onStickChange={setStuck}
        style={{ width: "100%" }}
      >
        {rows.map((row) => (
          <div key={row}>{row}</div>
        ))}
      </ScrollArea>
      <Button onClick={append}>Append line</Button>
      {stuck ? null : <Button onClick={jumpToLatest}>Jump to latest</Button>}
    </div>
  );
}

const gap = (element: HTMLElement) =>
  element.scrollHeight - element.clientHeight - element.scrollTop;
const atBottom = (element: HTMLElement) => waitFor(() => expect(gap(element)).toBeLessThan(2));
const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));

async function settleScroll(region: HTMLElement) {
  const position = () => [region.scrollTop, region.scrollHeight, region.clientHeight];
  await waitFor(async () => {
    const before = position();
    await frame();
    expect(position()).toEqual(before);
  });
}

// The jump control floats over the log, so showing it moves nothing.
const deployStyles = `
.deploy-log { position: relative; }
.deploy-log-line { font-family: var(--kb-font-mono); overflow-wrap: anywhere; }
.deploy-log-jump {
  position: absolute;
  inset-block-end: var(--kb-space-2);
  inset-inline: var(--kb-space-4);
  inline-size: fit-content;
  margin-inline: auto;
  border-radius: var(--kb-button-radius);
}
@media (prefers-reduced-motion: no-preference) and (forced-colors: none) {
  .deploy-log-jump {
    animation: deploy-log-jump-in
      calc(var(--kb-motion-duration-spring-engage) * var(--kb-surface-depth-motion))
      var(--kb-motion-easing-enter);
  }
  @supports (animation-timing-function: linear(0, 1)) {
    .deploy-log-jump { animation-timing-function: var(--kb-motion-easing-spring-engage); }
  }
}
@keyframes deploy-log-jump-in {
  from { opacity: 0; translate: 0 var(--kb-space-2); }
}
/* The button draws its own system border. */
@media (forced-colors: active) {
  .deploy-log-jump { border: 0; }
}
`;

const steps = [
  "Fetching the release branch",
  "Installing dependencies",
  "Compiling packages",
  "Running unit tests",
  "Building the container image",
  "Uploading the image",
  "Applying database migrations",
  "Starting new instances",
  "Waiting for health checks",
  "Shifting traffic",
  "Draining old instances",
  "Release is live",
];

function DeployWatch() {
  const title = React.useId();
  const root = React.useRef<HTMLDivElement>(null);
  const jump = React.useRef<HTMLButtonElement>(null);
  const [count, setCount] = React.useState(steps.length);
  const [target, setTarget] = React.useState(steps.length);
  // Line count when the reader scrolled up; `null` while following.
  const [seen, setSeen] = React.useState<number | null>(null);
  const deploying = count < target;
  const added = seen === null ? 0 : count - seen;

  React.useEffect(() => {
    if (count >= target) return;
    const timer = setTimeout(() => setCount(count + 1), 100);
    return () => clearTimeout(timer);
  }, [count, target]);

  const region = () => root.current?.querySelector<HTMLElement>('[role="region"]');
  function jumpToLatest() {
    const log = region();
    if (!log) return;
    log.scrollTop = log.scrollHeight;
    log.focus({ preventScroll: true });
  }
  function onStickChange(stuck: boolean) {
    // Scrolling back by hand removes a focused button too.
    if (stuck && document.activeElement === jump.current) region()?.focus({ preventScroll: true });
    setSeen(stuck ? null : count);
  }

  return (
    <Panel aria-labelledby={title} style={{ width: "100%" }}>
      <style>{deployStyles}</style>
      <Panel.Header>
        <h3 id={title}>Deploy log</h3>
        <Panel.Toolbar>
          <Status live tone={deploying ? "running" : "success"}>
            {deploying ? "Deploying" : "Deployed"}
          </Status>
          <Button size="sm" loading={deploying} onClick={() => setTarget(count + steps.length)}>
            Deploy
          </Button>
        </Panel.Toolbar>
      </Panel.Header>
      <Panel.Body>
        <div className="deploy-log">
          <ScrollArea
            ref={root}
            label="Deploy output"
            maxHeight="12rem"
            stickToBottom
            onStickChange={onStickChange}
          >
            <Stack gap="none">
              {Array.from({ length: count }, (_, index) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: the log only appends.
                <Text as="div" size="sm" className="deploy-log-line" key={index}>
                  {index + 1}. {steps[index % steps.length]}
                </Text>
              ))}
            </Stack>
          </ScrollArea>
          {seen === null ? null : (
            <div className="deploy-log-jump" data-kb-surface="floating" data-kb-renderer="css">
              <Button ref={jump} size="sm" variant="ghost" onClick={jumpToLatest}>
                Jump to latest
                {added > 0 ? ` (${added} new ${added === 1 ? "line" : "lines"})` : ""}
              </Button>
            </div>
          )}
        </div>
      </Panel.Body>
    </Panel>
  );
}

export const DeployLog: Story = {
  render: () => <DeployWatch />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const region = canvas.getByRole("region", { name: "Deploy output" });
    const deploy = canvas.getByRole("button", { name: "Deploy" });
    const jump = () => canvas.queryByRole("button", { name: /^Jump to latest/ });
    const deployed = () =>
      waitFor(() => expect(canvas.getByRole("status")).toHaveTextContent("Deployed"), {
        timeout: 5000,
      });
    await atBottom(region);
    await expect(jump()).toBeNull();

    const panel = canvas.getByRole("region", { name: "Deploy log" });
    const { height } = panel.getBoundingClientRect();
    region.scrollTop -= 80;
    await waitFor(() => expect(jump()).toHaveAccessibleName("Jump to latest"));
    await expect(panel.getBoundingClientRect().height).toBe(height);
    const reading = region.scrollTop;
    await userEvent.click(deploy);
    await deployed();
    await expect(jump()).toHaveAccessibleName("Jump to latest (12 new lines)");
    await expect(region.scrollTop).toBe(reading);

    await userEvent.click(canvas.getByRole("button", { name: /^Jump to latest/ }));
    await waitFor(() => expect(jump()).toBeNull());
    await expect(region).toHaveFocus();
    await atBottom(region);

    region.scrollTop -= 80;
    await waitFor(() => expect(jump()).toBeVisible());
    canvas.getByRole("button", { name: /^Jump to latest/ }).focus();
    region.scrollTop = region.scrollHeight;
    await waitFor(() => expect(jump()).toBeNull());
    await expect(region).toHaveFocus();
  },
};

export const StickToBottom: Story = {
  // A stress test of the follow behaviour, not an example to copy.
  tags: ["!dev", "!autodocs"],
  render: () => <LiveLog />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const region = canvas.getByRole("region", { name: "Live log" });
    const append = canvas.getByRole("button", { name: "Append line" });
    // Rendered only while `onStickChange` last reported false.
    const jump = () => canvas.queryByRole("button", { name: "Jump to latest" });
    await atBottom(region);

    // A rapid stream: one line per frame, faster than a smooth scroll settles.
    let behind = 0;
    for (let count = 0; count < 30; count++) {
      append.click();
      await frame();
      behind = Math.max(behind, gap(region));
      await expect(jump()).toBeNull();
    }
    await expect(behind).toBeLessThan(region.clientHeight / 2);
    await atBottom(region);
    await expect(jump()).toBeNull();

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      append.click();
      await frame();
      await frame();
      await expect(gap(region)).toBeLessThan(2);
    }

    await userEvent.click(append);
    await atBottom(region);
    await expect(append).toHaveFocus();

    // Scrolling up while a follow is in flight must win.
    append.click();
    await frame();
    region.scrollTop -= 80;
    await waitFor(() => expect(jump()).toBeVisible());
    const reading = region.scrollTop;
    append.click();
    await frame();
    await frame();
    await expect(region.scrollTop).toBe(reading);

    await userEvent.click(canvas.getByRole("button", { name: "Jump to latest" }));
    await waitFor(() => expect(jump()).toBeNull());
    await expect(region).toHaveFocus();
    append.click();
    await atBottom(region);

    // A row can land between a jump and its scroll event, whether the reader was far up or barely.
    for (const distance of [80, 10]) {
      region.scrollTop -= distance;
      await waitFor(() => expect(jump()).toBeVisible());
      canvas.getByRole("button", { name: "Jump to latest" }).click();
      append.click();
      await waitFor(() => expect(jump()).toBeNull());
      await atBottom(region);
    }

    // Jumping while a row lands every frame resumes following.
    region.scrollTop -= 80;
    await waitFor(() => expect(jump()).toBeVisible());
    for (let count = 0; count < 30; count++) {
      append.click();
      await frame();
      if (count === 10) canvas.getByRole("button", { name: "Jump to latest" }).click();
    }
    await waitFor(() => expect(jump()).toBeNull());
    await atBottom(region);

    // Hiding an ancestor zeroes every size; it is not the reader scrolling.
    const root = region.parentElement as HTMLElement;
    region.scrollTop -= 80;
    await waitFor(() => expect(jump()).toBeVisible());
    const place = region.scrollTop;
    root.style.display = "none";
    await settleScroll(region);
    root.style.display = "";
    await settleScroll(region);
    await expect(jump()).toBeVisible();
    await expect(region.scrollTop).toBe(place);

    canvas.getByRole("button", { name: "Jump to latest" }).click();
    await waitFor(() => expect(jump()).toBeNull());
    await atBottom(region);
    root.style.display = "none";
    await settleScroll(region);
    await expect(jump()).toBeNull();
    for (let count = 0; count < 5; count++) append.click();
    await settleScroll(region);
    root.style.display = "";
    await settleScroll(region);
    await expect(gap(region)).toBeLessThan(2);
    await expect(jump()).toBeNull();
  },
};

// Empty on purpose: the play function edits the rows, so real scroll anchoring applies.
function AnchoredLog() {
  const [stuck, setStuck] = React.useState(true);
  return (
    <div style={{ width: "100%" }}>
      <ScrollArea label="Capped log" maxHeight="12rem" stickToBottom onStickChange={setStuck}>
        <div data-rows />
        <div data-tail />
      </ScrollArea>
      <Text>{stuck ? "Following" : "Paused"}</Text>
    </div>
  );
}

export const FollowWithAnchoring: Story = {
  tags: ["!dev", "!autodocs"],
  render: () => <AnchoredLog />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const region = canvas.getByRole("region", { name: "Capped log" });
    const rows = region.querySelector("[data-rows]") as HTMLElement;
    const tail = region.querySelector("[data-tail]") as HTMLElement;
    const row = (height = 20) => {
      const element = document.createElement("div");
      element.textContent = "line";
      element.style.height = `${height}px`;
      return element;
    };
    const append = (count = 1, height = 20) =>
      rows.append(...Array.from({ length: count }, () => row(height)));
    const trim = () => rows.firstElementChild?.remove();
    const following = () => waitFor(() => expect(canvas.getByText("Following")).toBeVisible());
    const pause = async (distance: number) => {
      region.scrollTop -= distance;
      await waitFor(() => expect(canvas.getByText("Paused")).toBeVisible());
      await settleScroll(region);
    };
    append(40);
    await following();
    await atBottom(region);

    // A full log drops a row and gains one between a jump and its scroll event.
    await pause(200);
    region.scrollTop = region.scrollHeight;
    trim();
    append();
    await following();
    await atBottom(region);

    // The same jump with a gap, short rows, a wrapper or the window's edge at mid-view.
    for (const style of [
      "display: grid; gap: 60px",
      "display: grid; justify-items: start",
      "overflow-x: auto",
      "overflow: hidden",
      "transform: none",
    ]) {
      rows.style.cssText = style;
      const outside = style === "transform: none";
      region.style.marginTop = outside ? `${window.innerHeight - 60}px` : "";
      await settleScroll(region);
      region.scrollTop = region.scrollHeight;
      await following();
      await settleScroll(region);
      await pause(200);
      region.scrollTop = region.scrollHeight;
      trim();
      append();
      await following();
      await atBottom(region);
    }
    rows.removeAttribute("style");
    region.style.marginTop = "";
    await settleScroll(region);

    // The same rows inside one wrapper, from just above the end.
    await pause(10);
    region.scrollTop = region.scrollHeight;
    append(1, 40);
    await following();
    await atBottom(region);

    // Prepended history must not pull the reader down, whatever the last child is.
    for (const style of [{ display: "none" }, { position: "sticky", bottom: "0" }]) {
      tail.removeAttribute("style");
      Object.assign(tail.style, style);
      tail.textContent = "End of output";
      await settleScroll(region);
      region.scrollTop = region.scrollHeight;
      await following();
      await settleScroll(region);
      await pause(200);
      rows.prepend(...Array.from({ length: 30 }, () => row()));
      await settleScroll(region);
      await expect(canvas.getByText("Paused")).toBeVisible();
    }
    tail.removeAttribute("style");
    tail.textContent = "";

    // Without scroll anchoring, a full log slides under a reader who is scrolling up.
    region.scrollTop = region.scrollHeight;
    await following();
    rows.style.overflowAnchor = "none";
    await pause(100);
    for (let count = 0; count < 20; count++) {
      region.scrollTop -= 3;
      trim();
      append();
      await frame();
      await expect(canvas.getByText("Paused")).toBeVisible();
    }
    rows.removeAttribute("style");

    // Scrolling against the end while a full log turns over every frame.
    region.scrollTop = region.scrollHeight;
    await following();
    await pause(100);
    for (let count = 0; count < 30; count++) {
      region.scrollTop += 30;
      trim();
      append();
      await frame();
    }
    await following();
    await atBottom(region);
  },
};
