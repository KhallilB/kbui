import { Button } from "@kb.ui/react";
import { useState } from "react";
import { variants } from "./playground-model";
import "./compact-playground.css";

export function CompactPlayground() {
  const [variant, setVariant] = useState<(typeof variants)[number]>("primary");
  const [presses, setPresses] = useState(0);
  const styleName = (value: string) => value.charAt(0).toUpperCase() + value.slice(1);

  return (
    <main className="kbui-site compact-playground" aria-label="Button playground">
      <div className="compact-panel">
        <label className="compact-picker">
          Button style
          <select
            value={variant}
            onChange={(event) => {
              const selected = variants[event.currentTarget.selectedIndex];
              if (selected) setVariant(selected);
              setPresses(0);
            }}
          >
            {variants.map((value) => (
              <option key={value} value={value}>
                {styleName(value)}
              </option>
            ))}
          </select>
        </label>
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
      </div>
    </main>
  );
}
