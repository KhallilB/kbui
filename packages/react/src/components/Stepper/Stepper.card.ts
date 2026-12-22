import { defineCard } from "../../protocol/card";
import { placement } from "./Stepper.placement";

export default defineCard({
  role: "navigation",
  use: "Show where someone is in an ordered, multi-step task.",
  instead: {
    Tabs: "the sections are peers that can be opened in any order",
    Progress: "one measured value matters and the steps have no names",
  },
  slots: { indicator: { roles: ["text", "media"], max: 1 } },
  requires: ["label", "steps", "current"],
  prompts: {
    pick: ["Show which stage of account setup someone has reached"],
    nearMiss: {
      Tabs: ["Switch between the profile and billing sections"],
      Progress: ["Show how much of a file has uploaded"],
    },
  },
  placement,
});
