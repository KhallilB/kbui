import { tokens } from "@kb.ui/tokens";
import "@kb.ui/react/styles.css";
import { Button, Card, Dialog, Grid, Input } from "@kb.ui/react";
import { SPRINGS, type SpringConfig, usePointerLight, useSpringValue } from "@kb.ui/react/motion";
import { createThemeScheme, type ThemeScheme } from "@kb.ui/tokens/theme";
import { useRef } from "react";

export const white: string = tokens.white;
const press: SpringConfig = SPRINGS.press;
export const cobaltScheme: ThemeScheme = createThemeScheme({ id: "cobalt", leadHue: 262 });

export const Glow = () => {
  const ref = useRef<HTMLDivElement>(null);
  const light = usePointerLight(ref);
  const lift = useSpringValue(light.active ? 1 : 0, press);
  return <div ref={ref} style={{ translate: `0 ${-lift}px` }} {...light.handlers} />;
};

export const App = () => (
  <Grid>
    <Card>
      <Dialog>
        <Dialog.Trigger render={<Button />}>Delete</Dialog.Trigger>
        <Dialog.Content title="Delete project" description="This cannot be undone.">
          <Input label="Type the project name" />
          <Dialog.Actions>
            <Dialog.Close render={<Button variant="ghost" />}>Cancel</Dialog.Close>
            <Button variant="danger">Delete</Button>
          </Dialog.Actions>
        </Dialog.Content>
      </Dialog>
    </Card>
  </Grid>
);
