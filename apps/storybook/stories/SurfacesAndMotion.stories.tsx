import {
  Badge,
  Button,
  Callout,
  Card,
  CodeBlock,
  ConfirmAction,
  CopyableText,
  Dialog,
  FilterChip,
  Heading,
  Inline,
  Input,
  Link,
  Panel,
  Progress,
  Select,
  Stack,
  Stat,
  Status,
  Switch,
  Tabs,
  Text,
  ToggleButton,
  ToggleGroup,
  Toolbar,
} from "@kb.ui/react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, userEvent, within } from "storybook/test";

type Depth = "subtle" | "standard" | "expressive" | "off";

const DEPTHS: readonly Depth[] = ["subtle", "standard", "expressive", "off"];

function SurfacesShowcase() {
  const [depth, setDepth] = useState<Depth>("standard");
  const [selectedChip, setSelectedChip] = useState(true);
  const [secondaryChip, setSecondaryChip] = useState(false);
  const [liveSync, setLiveSync] = useState(true);
  const [tab, setTab] = useState("overview");
  const [dialogOpen, setDialogOpen] = useState(false);

  return (
    <div data-kb-depth={depth} style={{ padding: 24, maxWidth: 960, margin: "0 auto" }}>
      <Stack gap="lg">
        <Inline justify="between" align="center">
          <Stack gap="sm">
            <Heading level={2}>Surfaces &amp; motion system</Heading>
            <Text tone="muted">
              Quiet matte stone for reading, cast optical resin for touch, frosted glass for
              overlays.
            </Text>
          </Stack>
          <Inline gap="sm" align="center">
            <Text size="sm" tone="muted">
              Depth:
            </Text>
            <ToggleGroup aria-label="Surface depth">
              {DEPTHS.map((level) => (
                <ToggleButton
                  key={level}
                  size="sm"
                  pressed={depth === level}
                  onPressedChange={(pressed) => {
                    if (pressed) setDepth(level);
                  }}
                >
                  {level}
                </ToggleButton>
              ))}
            </ToggleGroup>
          </Inline>
        </Inline>

        <Card>
          <Stack gap="md">
            <Inline justify="between" align="center">
              <Heading level={3}>1. Cast resin triggers (raised, flush, ghost)</Heading>
              <Badge>WebGL + CSS fallback</Badge>
            </Inline>
            <Toolbar aria-label="Primary actions">
              <Button variant="primary">Publish release</Button>
              <Button variant="secondary">Save draft</Button>
              <Button variant="ghost">Preview</Button>
              <ConfirmAction
                title="Archive release?"
                description="You can restore archived releases from settings."
                confirmLabel="Archive"
                onConfirm={() => undefined}
              >
                Archive
              </ConfirmAction>
            </Toolbar>
            <Inline gap="sm" align="center">
              <FilterChip
                label="Raised when active"
                selected={selectedChip}
                onSelectedChange={setSelectedChip}
              />
              <FilterChip
                label="Flush at rest"
                selected={secondaryChip}
                onSelectedChange={setSecondaryChip}
              />
              <CopyableText value="bun add @kb.ui/react" label="Install command" />
              <Link href="#surfaces" appearance="standalone">
                Read surface guide
              </Link>
            </Inline>
          </Stack>
        </Card>

        <Panel>
          <Stack gap="md">
            <Inline justify="between" align="center">
              <Heading level={3}>2. Recessed wells &amp; navigation tracks</Heading>
              <Status tone="success">Aligned to 10° softbox</Status>
            </Inline>
            <Tabs
              value={tab}
              onValueChange={(value) => {
                if (typeof value === "string") setTab(value);
              }}
            >
              <Tabs.List>
                <Tabs.Tab value="overview">Overview</Tabs.Tab>
                <Tabs.Tab value="tokens">Tokens</Tabs.Tab>
                <Tabs.Tab value="motion">Motion</Tabs.Tab>
              </Tabs.List>
              <Tabs.Panel value="overview">
                <Stack gap="sm">
                  <Inline gap="md">
                    <Input label="Release tag" defaultValue="v0.15.0" />
                    <Select
                      label="Default depth"
                      value={depth}
                      onValueChange={(value) => {
                        if (
                          value === "subtle" ||
                          value === "standard" ||
                          value === "expressive" ||
                          value === "off"
                        ) {
                          setDepth(value);
                        }
                      }}
                      options={[
                        { value: "subtle", label: "Subtle" },
                        { value: "standard", label: "Standard" },
                        { value: "expressive", label: "Expressive" },
                        { value: "off", label: "Off (CSS)" },
                      ]}
                    />
                  </Inline>
                  <Switch
                    label="Sync theme transitions"
                    checked={liveSync}
                    onCheckedChange={setLiveSync}
                  />
                  <Progress label="Migration coverage" value={67} max={72} />
                </Stack>
              </Tabs.Panel>
              <Tabs.Panel value="tokens">
                <CodeBlock language="css">
                  {`:root {\n  --kb-surface-raised-lift-rest: 2.6px;\n  --kb-motion-easing-spring-engage: linear(0, 0.1449, 0.4064, ...);\n}`}
                </CodeBlock>
              </Tabs.Panel>
              <Tabs.Panel value="motion">
                <Callout tone="info" title="Motion parity">
                  Hover tilt, magnetic proximity, and solitary waves disable cleanly under
                  prefers-reduced-motion, forced-colors, and data-kb-depth=&quot;off&quot;.
                </Callout>
              </Tabs.Panel>
            </Tabs>
          </Stack>
        </Panel>

        <Inline gap="md" align="stretch">
          <Card style={{ flex: "1 1 260px" }}>
            <Stack gap="sm">
              <Heading level={3}>3. Flat ground canvas</Heading>
              <Inline gap="lg">
                <Stat label="Surface planes" value="6" />
                <Stat label="Shared contexts" value="1" />
              </Inline>
              <Text size="sm" tone="muted">
                Reading surfaces stay matte with zero WebGL overhead so tactile controls stand out.
              </Text>
            </Stack>
          </Card>

          <Card style={{ flex: "1 1 260px" }}>
            <Stack gap="sm">
              <Heading level={3}>4. Floating frosted overlays</Heading>
              <Text size="sm" tone="muted">
                Dialogs use translucent frosted glass while internal controls mount on the overlay
                plane above the backdrop.
              </Text>
              <div>
                <Button variant="secondary" onClick={() => setDialogOpen(true)}>
                  Open frosted dialog
                </Button>
              </div>
            </Stack>
          </Card>
        </Inline>
      </Stack>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <Dialog.Content
          data-kb-overlay-surface=""
          title="Floating surface preview"
          description="Controls inside this dialog render on the shared overlay compositor plane without background buttons bleeding through the backdrop."
        >
          <Dialog.Footer>
            <Dialog.Close render={<Button variant="secondary">Cancel</Button>} />
            <Button variant="primary" onClick={() => setDialogOpen(false)}>
              Confirm
            </Button>
          </Dialog.Footer>
        </Dialog.Content>
      </Dialog>
    </div>
  );
}

const meta = {
  title: "Site/Surfaces and motion",
  component: SurfacesShowcase,
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof SurfacesShowcase>;

export default meta;
type Story = StoryObj<typeof meta>;

export const SystemOverview: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const subtle = canvas.getByRole("button", { name: "subtle" });
    const root = subtle.closest("[data-kb-depth]");
    expect(root).toHaveAttribute("data-kb-depth", "standard");
    await userEvent.click(subtle);
    expect(root).toHaveAttribute("data-kb-depth", "subtle");
    const standard = canvas.getByRole("button", { name: "standard" });
    await userEvent.click(standard);
    expect(root).toHaveAttribute("data-kb-depth", "standard");
    expect(root).toContainElement(standard);
  },
};
