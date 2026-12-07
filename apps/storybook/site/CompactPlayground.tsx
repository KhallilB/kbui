import components from "virtual:kbui-compact-components";
import { Button } from "@kb.ui/react";
import { type ReactNode, useState } from "react";
import { previewGlobals } from "./catalog-model";
import { variants } from "./playground-model";
import { readSiteTheme } from "./site-theme";
import "./compact-playground.css";

const styleName = (value: string) => value.charAt(0).toUpperCase() + value.slice(1);

function Picker({
  label,
  value,
  onChange,
  children,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
}) {
  return (
    <label className="compact-picker">
      {label}
      <span className="compact-select">
        <select value={value} onChange={(event) => onChange(event.currentTarget.value)}>
          {children}
        </select>
      </span>
    </label>
  );
}

export function CompactPlayground() {
  const [componentId, setComponentId] = useState("button");
  const [variant, setVariant] = useState<(typeof variants)[number]>("primary");
  const [presses, setPresses] = useState(0);
  const [theme] = useState(readSiteTheme);
  const component = components.find((entry) => entry.id === componentId);
  const showButton = componentId === "button";

  return (
    <main className="kbui-site compact-playground" aria-label="Component playground">
      <div className="compact-panel" data-canvas={showButton ? "button" : "story"}>
        <div className="compact-controls">
          <Picker label="Component" value={componentId} onChange={setComponentId}>
            {components.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </Picker>
          {showButton && (
            <Picker
              label="Button style"
              value={variant}
              onChange={(value) => {
                const selected = variants.find((item) => item === value);
                if (selected) setVariant(selected);
                setPresses(0);
              }}
            >
              {variants.map((value) => (
                <option key={value} value={value}>
                  {styleName(value)}
                </option>
              ))}
            </Picker>
          )}
        </div>
        {showButton ? (
          <div className="compact-preview">
            <Button variant={variant} onClick={() => setPresses((count) => count + 1)}>
              Save changes
            </Button>
            <p role="status">
              {presses
                ? `${styleName(variant)} button pressed ${presses === 1 ? "once" : `${presses} times`}.`
                : "Pick a style, then press the button."}
            </p>
          </div>
        ) : (
          component && (
            <iframe
              key={component.id}
              title={`${component.name} example`}
              src={`../storybook/iframe.html?id=${encodeURIComponent(component.defaultStoryId)}&viewMode=story&embed=true${previewGlobals({ theme })}`}
            />
          )
        )}
      </div>
    </main>
  );
}
