export type ReleaseCopy = { title: string; highlights: string[]; upgrade?: string[] };

export const releaseNotes: Record<string, ReleaseCopy> = {
  "0.18.0": {
    title: "Visible Switch knobs and updated package documentation",
    highlights: [
      "The Switch knob stays visible on its track. Resin controls fall back to CSS when the surrounding layout would hide them.",
      "The React, CSS and tokens packages now include the license and working links to the documentation.",
    ],
  },
  "0.16.0": {
    title: "Keyboard shortcuts and more control over themes",
    highlights: [
      "The new Kbd component displays keyboard shortcuts with a spoken label.",
      "Status and Callout now offer an attention tone for work that needs action.",
      "You can customize Checkbox indicators and add decorative icons to FilterChip.",
      "Themes can set display type, keyboard focus rings and button borders, edges and hover shadows. Choose CSS rendering to keep custom fills during interaction.",
    ],
  },
  "0.12.0": {
    title: "Recipes you can connect to your app",
    highlights: [
      "Five maintained recipes are released: three flow recipes, ListDetail and Inbox on one shared list-and-detail contract and RequestIntake on an intake contract, and two composition recipes, PageHeader and FormSection.",
      "RequestIntake prepares a request with a title, description, owner, optional reviewers, a bounded quantity and optional attachments. People review it, edit the retained draft or start another. Nothing is sent; connect your own service.",
      "Each flow recipe's guide follows one template and lists the contract guarantees its recipe meets.",
      "Connect a list-and-detail recipe through preview seams: router, commit, validate, copy, loading, landmark and header. Inbox threads take replies, and commit can return an error no field owns under form. Preview names and shapes may still change before 1.0.",
      "Flow recipes show a loading state while records arrive and fit inside an app shell that already has its own main landmark and page heading. Inbox shows replies saved on your server, and a form error keeps the draft and moves focus to the save or send control.",
      "Records that change after a flow recipe loads are matched by id, so the open record, drafts and pending saves stay with the right record.",
      "A failed save keeps the draft and shows a visible, announced message. Server validation errors behave like client ones.",
      "Recipes and the workspace demo use the package form components: FormSection composes Fieldset, Inbox replies use Textarea, and workspace settings use Fieldset, FormActions and a linked ErrorSummary.",
      "New in the React package: PageHeader, StatsRow, ConfirmAction and Stack, and the Dashboard, Form, Settings, Gallery and SupportingPane layout intents with FormSection.",
      "Panel takes opaque for a solid surface without backdrop blur. Skeleton's auto variant shapes placeholders from the content it wraps, and Spinner and Skeleton motion is refined.",
      "The token build checks token kinds, CSS value syntax and alias type compatibility, and rejects alias cycles in light, dark and forced-colors modes.",
      "Layout fixes: Grid collapses on its own width, cards use compact padding in narrow containers, vertical Tabs stack below 48rem of their width, surface actions end-align, and Table and Collection keep words whole.",
      "Prop renames: Inbox's sendReply is now commit, ListDetail's initialRequests is now requests, and Inbox's initialThreads is now threads.",
      "Class renames for restyled copies: ListDetail's request-flow classes now start with list-detail, and its editor is list-detail-composer. Inbox's inbox-index and inbox-letter are now inbox-list and inbox-detail.",
    ],
  },
  "0.10.0": {
    title: "New package names and more reliable forms",
    highlights: [
      "Packages move to the @kb.ui scope. Stable npm publication begins with 0.10.1. Versions 0.9.1 and 0.10.0 have no package downloads.",
      "Form controls preserve explicit accessibility validation states.",
      "Focus, invalid, read-only, and high-contrast styles stay consistent.",
      "Component refs and catalog previews follow their documented contracts.",
    ],
    upgrade: [
      "Remove @kbui/react, @kbui/css, and @kbui/tokens dependencies and legacy tarball URLs. Install a published @kb.ui/react version from 0.10.1 onward; keep optional @kb.ui/css and @kb.ui/tokens on the same version.",
      "Replace @kbui/ with @kb.ui/ in JavaScript, TypeScript, stylesheet imports, and build configuration. Import @kb.ui/react/styles.css once at the app root.",
      "Update the installed-version guard path to node_modules/@kb.ui/react/dist/check-versions.js and dependency-update patterns to @kb.ui/*.",
      "Releases through 0.9.0 keep the @kbui names and GitHub tarball installation. Do not mix old and new package names or installed versions.",
    ],
  },
  "0.9.1": {
    title: "Clearer release notes and dark editor selections",
    highlights: [
      "Read the public summary of the components and editable examples introduced in 0.9.0.",
      "The selected editor mode stays readable in dark theme.",
    ],
  },
  "0.9.0": {
    title: "More components and editable examples",
    highlights: [
      "Build with native typography, responsive layouts, and resizable panels.",
      "Search and select options with Combobox and MultiSelect.",
      "Edit component examples in the catalog, with CSS and Tailwind starters.",
      "Segmented controls have sliding selections and primary or neutral colors.",
    ],
  },
  "0.8.0": {
    title: "A new look, in both themes",
    highlights: [
      "Monochrome surfaces, a persimmon accent, and deeper cards are now the defaults.",
      "Charts and status indicators have dedicated colors for current, visited, changed, and error states.",
    ],
  },
  "0.7.0": {
    title: "Easier styling and more flexible dialogs",
    highlights: [
      "Adjust surface depth, lighting, and motion with shared tokens.",
      "Compose themed dialogs with a header, body, and footer.",
      "The React package includes its stylesheet. Style components with classes, tokens, or Tailwind.",
      "Button labels stay readable in high-contrast mode.",
    ],
  },
  "0.6.0": {
    title: "Forms that do more",
    highlights: [
      "Let people select options, adjust quantities, and review files before uploading.",
      "Add icons and a clear action to search fields.",
      "Try components in the live catalog, with examples and code to take into your app.",
    ],
  },
  "0.5.0": {
    title: "Cards and responsive layouts",
    highlights: [
      "Group related content in Card and arrange it with Grid.",
      "A version check helps keep installed kbui packages in sync.",
    ],
  },
  "0.4.0": {
    title: "Labels that keep their case",
    highlights: ["Keep branch names and paths in their original case, even in monospace badges."],
  },
  "0.3.0": {
    title: "More components for everyday screens",
    highlights: [
      "Add messages, metrics, progress, tooltips, menus, and toolbars.",
      "Use plain badges and tune text sizes to suit your app.",
    ],
  },
  "0.2.0": {
    title: "Panels with more depth",
    highlights: ["Raised edges, recessed wells, and clearer dark surfaces for panels."],
    upgrade: [
      "Rename Facet to Panel in imports, types, class names, and CSS tokens.",
      "Remove cut and FacetCut, plus the old facet cut, corner, edge, and seam-active tokens. Use box-shadow values for custom shadows.",
    ],
  },
  "0.1.0": {
    title: "The first kbui release",
    highlights: [
      "Shared tokens, faceted panels, and status labels.",
      "React, CSS, and tokens ship together as matching packages.",
    ],
  },
};
