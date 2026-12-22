import { defineCard } from "../../protocol/card";

export default defineCard({
  role: "navigation",
  use: "Search every page and action of an app from one dialog and run the chosen one.",
  instead: {
    Combobox: "the choice is a form value that stays in the field",
    Menu: "there are a few actions that belong to one control",
    Dialog: "the task needs its own content or fields",
  },
  slots: { items: { roles: ["navigation", "action"] } },
  requires: ["items", "onSelect"],
  prompts: {
    pick: ["Let people jump to any page or action from the keyboard"],
    nearMiss: {
      Combobox: ["Pick the owner of a task in a form"],
      Menu: ["Offer rename and delete for one row"],
    },
  },
});
