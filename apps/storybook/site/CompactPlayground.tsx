import components from "virtual:kbui-compact-components";
import { Button } from "@kb.ui/react";
import { useState } from "react";
import { ComponentBrowser } from "./ComponentBrowser";
import { previewGlobals } from "./catalog-model";
import { variants } from "./playground-model";
import { readSiteTheme } from "./site-theme";
import "./compact-playground.css";

function ButtonPreview({ variant, label }: { variant: (typeof variants)[number]; label: string }) {
  const [presses, setPresses] = useState(0);
  return (
    <div className="compact-preview">
      <Button variant={variant} onClick={() => setPresses((count) => count + 1)}>
        Save changes
      </Button>
      <p role="status">
        {presses
          ? `${label} button pressed ${presses === 1 ? "once" : `${presses} times`}.`
          : "Choose an example, then press the button."}
      </p>
    </div>
  );
}

export function CompactPlayground() {
  const [componentId, setComponentId] = useState("button");
  const [choices, setChoices] = useState<Record<string, string>>({});
  const [theme] = useState(readSiteTheme);
  const component = components.find((entry) => entry.id === componentId);
  if (!component) throw new Error(`Missing playground component: ${componentId}`);
  const exampleId = choices[componentId] ?? component.defaultStoryId;
  const variant =
    componentId === "button" && variants.find((item) => exampleId === `components-button--${item}`);
  return (
    <main className="kbui-site compact-playground" aria-label="Component playground">
      <div className="compact-panel">
        <div className="compact-controls">
          <ComponentBrowser component={component} onSelect={setComponentId} />
          <label className="compact-picker">
            Example
            <span className="compact-select">
              <select
                value={exampleId}
                onChange={(event) =>
                  setChoices({ ...choices, [componentId]: event.currentTarget.value })
                }
              >
                {component.examples.map((example) => (
                  <option key={example.id} value={example.id}>
                    {example.name}
                  </option>
                ))}
              </select>
            </span>
          </label>
          <p className="component-summary">{component.description}</p>
        </div>
        {variant ? (
          <ButtonPreview
            key={variant}
            variant={variant}
            label={variant.charAt(0).toUpperCase() + variant.slice(1)}
          />
        ) : (
          <iframe
            key={exampleId}
            title={`${component.name} example`}
            src={`../storybook/iframe.html?id=${encodeURIComponent(exampleId)}&viewMode=story&embed=true${previewGlobals({ theme })}`}
          />
        )}
      </div>
    </main>
  );
}
