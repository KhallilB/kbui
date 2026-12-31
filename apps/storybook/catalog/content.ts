export type FlowFamily = "list-detail" | "intake";

/** Task policy the flow contract reads; a constant in the demo, not a prop. */
export type RecipePolicy = {
  /** Container width below which list and detail stop sharing the row. */
  collapseBelow: `${number}rem`;
  /** Whether the context aside shows when a record first opens. */
  context: "open" | "closed";
  /** Whether a commit edits the record or appends to it. */
  commit: "edit" | "append";
};

export type RecipeDefinition = {
  id: string;
  name: string;
  description: string;
  storyFile: string;
  defaultStoryId: string;
  components: string[];
  files: string[];
  /** Shared flow contract the demo must pass, in `stories/<flow>-flow/`. */
  flow: FlowFamily;
  policy?: RecipePolicy | undefined;
};

export const recipeDefinitions: RecipeDefinition[] = [
  {
    id: "listdetail",
    name: "ListDetail",
    description:
      "An operations queue with record details, supporting context and a validated edit form.",
    storyFile: "apps/storybook/recipes/ListDetail.stories.tsx",
    defaultStoryId: "recipes-listdetail--request-queue",
    components: [
      "Container",
      "Grid",
      "Heading",
      "Text",
      "Inline",
      "Split",
      "Panel",
      "Button",
      "Status",
      "Input",
      "Select",
      "PageHeader",
      "FormSection",
    ],
    files: [
      "apps/storybook/recipes/ListDetail.tsx",
      "apps/storybook/recipes/flow-router.ts",
      "apps/storybook/recipes/list-detail-controller.ts",
      "apps/storybook/recipes/list-detail.css",
    ],
    flow: "list-detail",
    policy: { collapseBelow: "48rem", context: "open", commit: "edit" },
  },
  {
    id: "inbox",
    name: "Inbox",
    description: "Read messages, write replies, and ask about a synthetic maintenance reading.",
    storyFile: "apps/storybook/recipes/Inbox.stories.tsx",
    defaultStoryId: "recipes-inbox--correspondence",
    components: [
      "Button",
      "Container",
      "Grid",
      "Heading",
      "Inline",
      "Input",
      "PageHeader",
      "Panel",
      "RadioGroup",
      "Split",
      "Stack",
      "Text",
      "Textarea",
    ],
    files: [
      "apps/storybook/recipes/Inbox.tsx",
      "apps/storybook/recipes/ReviewReading.tsx",
      "apps/storybook/recipes/flow-router.ts",
      "apps/storybook/recipes/list-detail-controller.ts",
      "apps/storybook/recipes/inbox.css",
    ],
    flow: "list-detail",
    policy: { collapseBelow: "42rem", context: "closed", commit: "append" },
  },
  {
    id: "requestintake",
    name: "RequestIntake",
    flow: "intake",
    description:
      "Prepare a request with attachments or correct a catalog import and save its price mapping.",
    storyFile: "apps/storybook/recipes/RequestIntake.stories.tsx",
    defaultStoryId: "recipes-requestintake--submit-request",
    components: [
      "Button",
      "Callout",
      "Combobox",
      "DescriptionList",
      "ErrorSummary",
      "Fieldset",
      "FileInput",
      "Form",
      "FormActions",
      "Heading",
      "Input",
      "MultiSelect",
      "NumberField",
      "PageHeader",
      "Select",
      "Stack",
      "Text",
      "Textarea",
    ],
    files: [
      "apps/storybook/recipes/RequestIntake.tsx",
      "apps/storybook/recipes/ImportReview.tsx",
      "apps/storybook/recipes/request-intake-model.ts",
      "apps/storybook/recipes/request-intake.css",
    ],
  },
];

/** Retired recipe id → package component id; old recipe URLs redirect there. */
export const retiredRecipes: Record<string, string> = {
  pageheader: "pageheader",
  formsection: "formsection",
};

export const systemGuide = "docs/guides/components-and-recipes.md";
