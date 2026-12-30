import * as chat from "@kb.ui/chat";
import * as core from "@kb.ui/chat-core";

export const companion: typeof core = chat;
if (!Object.keys(core).every((key) => key in companion))
  throw new Error("Missing chat-core re-export");
for (const key of ["assessEvidence", "summarizeReturn", "compareReviews"] as const) {
  if (typeof core[key] !== "function" || companion[key] !== core[key])
    throw new Error(`Invalid chat-core export: ${key}`);
}
