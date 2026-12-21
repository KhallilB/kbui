import { defineCard } from "../../protocol/card";

export default defineCard({
  role: "text",
  use: "Show the keys for a keyboard shortcut.",
  instead: {
    Code: "the text is a literal command",
    Button: "the user activates the command here",
  },
  slots: { key: { roles: ["text"] } },
  requires: ["keys"],
  prompts: {
    pick: ["Show the keyboard shortcut for opening search"],
    nearMiss: {
      Code: ["Display the command to install a package"],
      Button: ["Open the search dialog on click"],
    },
  },
});
