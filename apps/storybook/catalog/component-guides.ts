import { accessibilityGuides } from "./accessibility-guides.ts";
import type { AccessibilityGuide } from "./accessibility-standards";

export type ComponentGuide = {
  use: string;
  example: { title: string; description: string };
  tips: string[];
  accessibility: AccessibilityGuide;
};

export const componentGuides: Record<string, ComponentGuide> = {
  ToggleButton: {
    use: "Turn a persistent setting on or off using one labeled action.",
    example: {
      title: "Pin a view",
      description: "Activate the same control again to clear its pressed state.",
    },
    tips: [
      "Keep the action name stable as its state changes. Use `pressed` and `onPressedChange` when the state is shared elsewhere.",
    ],
    accessibility: accessibilityGuides.ToggleButton,
  },
  ToggleGroup: {
    use: "Let people turn on multiple related options within one named group.",
    example: {
      title: "Set formatting options",
      description: "Move between options with the arrow keys and toggle each independently.",
    },
    tips: [
      "Use distinct `value` strings on the child `ToggleButton` controls. Supply `aria-label` or `aria-labelledby` on the group.",
    ],
    accessibility: accessibilityGuides.ToggleGroup,
  },
  FilterChip: {
    use: "Keep a filter visible and let people change its selection or remove it.",
    example: {
      title: "Refine a list",
      description:
        "Toggle a filter with its label button, or remove it with the named adjacent button.",
    },
    tips: [
      "Update `selected` in `onSelectedChange`. If removal unmounts a focused chip, move focus to a nearby filter or the add-filter control.",
    ],
    accessibility: accessibilityGuides.FilterChip,
  },
  TreeList: {
    use: "Present nested items that people can explore by opening one branch at a time.",
    example: {
      title: "Browse a resource hierarchy",
      description:
        "Open a branch, follow its connector rail, and use leaf links to open a resource.",
    },
    tips: [
      "Give each item a stable ID. Use noninteractive labels for branches and put navigational links on leaves. Use `maxVisualDepth` to cap indentation.",
      "Use `<mark>` for a relevant phrase within a label. The highlight follows the current theme and wraps with the surrounding text.",
    ],
    accessibility: accessibilityGuides.TreeList,
  },
  Avatar: {
    use: "Identify a person or organization consistently when a photo is loading, absent or broken.",
    example: {
      title: "Recognize collaborators",
      description:
        "Explore 24 initials identities, six original portraits and five clipping shapes, then pair a fixed-size portrait with a visible name and role.",
    },
    tips: [
      "Use `decorative` beside an equivalent visible name to avoid duplicate announcements.",
      "Supply `initials` for locale-specific name conventions; keep presence and actions in separate labeled controls.",
    ],
    accessibility: accessibilityGuides.Avatar,
  },
  Image: {
    use: "Reserve space before an image loads and keep the same alternative when its request fails.",
    example: {
      title: "Frame media without layout jumps",
      description:
        "Compare `cover` and `contain`, fixed ratios, intrinsic dimensions, and replacement after failure.",
    },
    tips: [
      "Use `contain` for products and documents whose edges matter; `position` selects a cover crop focal point.",
      "Use `ratio=auto` with both width and height for intrinsic framing; choose `srcSet`, sizes and loading for the real screen.",
    ],
    accessibility: accessibilityGuides.Image,
  },
  Thumbnail: {
    use: "Present identifiable products, image studies and attachments with persistent captions and metadata.",
    example: {
      title: "Build a readable media collection",
      description:
        "Compose `Thumbnail` figures inside `Grid` list items; use a caption `Link` for navigation or `Dialog` trigger for inspection.",
    },
    tips: [
      "Keep filenames, format and size in the caption; never infer file metadata from a URL.",
      "Use one clear native action per item. `Grid` preserves reading order and `Dialog` supplies modal focus behavior.",
    ],
    accessibility: accessibilityGuides.Thumbnail,
  },
  CopyableText: {
    use: "Let people copy an identifier, command or reference without selecting it precisely.",
    example: {
      title: "Share a precise support reference",
      description:
        "Preserve case and whitespace, confirm completed copies and recover from denied clipboard access.",
    },
    tips: [
      "`value` is authoritative even when `children` formats its display; expanding or failure reveals exact value for inspection and manual copying.",
      "Use `truncate` for full-value disclosure, `tone` for color, `highlight` for literal emphasis and automatic URL/email/code detection. Override ambiguous content with `format=text` or `format=code`. Use `mono=false` for prose.",
      "Success resets after two seconds by default. Errors remain until retry or content change; callbacks report only current writes.",
    ],
    accessibility: accessibilityGuides.CopyableText,
  },
  CodeBlock: {
    use: "Present copyable commands, configuration and source in an explicit block listing.",
    example: {
      title: "Copy a command exactly",
      description:
        "Use the same source for display and clipboard, with readable syntax, optional line numbers and a collapsible viewport.",
    },
    tips: [
      "`CodeBlock` always renders a block; use `Code` for inline literals or automatic block selection.",
      "Use a filename as the title to detect the language. Numbered excerpts can supply the path and line numbers in the source string.",
      "Set `language` to `diff` for a unified diff. File headers and the `title` supply the grammar for the changed code; `diffLanguage` overrides both.",
      "Copy always writes the original string, including any path and line prefixes supplied in that string.",
      "Use `title` to name the scroll region and localize copy feedback through shared props. `code.css` supplies shared styles and `codeblock.css` keeps untitled toolbar actions in normal flow.",
    ],
    accessibility: accessibilityGuides.CodeBlock,
  },
  Collection: {
    use: "Work through records using sorting, search, facets, page selection and explicit bulk actions.",
    example: {
      title: "Manage a project directory",
      description:
        "Select records across pages, archive them, filter by status, and compare server ownership and failure states.",
    },
    tips: [
      "Select this page affects eligible visible records only; query and facet changes clear selection.",
      "Use server mode for remote datasets and `useCollection` for custom lists. Applications own authorization, fetching and mutation recovery.",
    ],
    accessibility: accessibilityGuides.Collection,
  },
  DescriptionList: {
    use: "Present named facts about one record; choose `Table` for column-by-column comparison.",
    example: {
      title: "Scan project details",
      description: "Aligned terms and rich values stack in narrow parents.",
    },
    tips: ["Group one Term before one or more Detail values inside each Item."],
    accessibility: accessibilityGuides.DescriptionList,
  },
  CollectionList: {
    use: "Group records people scan by name, summary, status and actions.",
    example: {
      title: "Browse projects",
      description: "Compare ordered and filtered lists with aligned metadata.",
    },
    tips: [
      "Use native `ol` for meaningful order; put useful empty/error guidance outside an empty list.",
    ],
    accessibility: accessibilityGuides.CollectionList,
  },
  CollectionRow: {
    use: "Summarize a record with leading content, details, metadata and independent actions.",
    example: {
      title: "Review a project record",
      description: "Compare independent selection, navigation and actions.",
    },
    tips: ["Use `Link` for the record name. Keep `Button` and `Menu` actions separate."],
    accessibility: accessibilityGuides.CollectionRow,
  },
  Table: {
    use: "Compare related records with native table relationships and optional controlled interactions.",
    example: {
      title: "Review team workload",
      description: "Compare sorting, eligible selection, row actions and sticky layouts.",
    },
    tips: ["Use ScrollContainer for bounded overflow and verify sticky cells at narrow widths."],
    accessibility: accessibilityGuides.Table,
  },
  Container: {
    use: "Align page sections with a shared width and responsive side padding.",
    example: {
      title: "Give a workspace a shared page boundary",
      description:
        "Keep headings, actions and content inside one centered page. Try different sizes in the complete page example.",
    },
    tips: [
      "Maximum widths include side padding. Use the same size to align page sections.",
      "Turn off gutters when the parent already provides side padding.",
    ],
    accessibility: accessibilityGuides.Container,
  },
  Dashboard: {
    use: "Lay out an overview page as a header, a row of metrics, then primary and secondary panels.",
    example: {
      title: "Rebuild a sales dashboard",
      description:
        "Panels sit two thirds and one third on wide pages and stack, primary first, on narrow ones.",
    },
    tips: [
      "Use `Dashboard` instead of `Container`; it sets the page width and gutters.",
      "Put freshness or partial-data notes in the header as text, beside the page title.",
    ],
    accessibility: accessibilityGuides.Dashboard,
  },
  Inline: {
    use: "Arrange independent content or actions in a row that wraps when space runs out.",
    example: {
      title: "Keep related actions together",
      description:
        "Actions retain their native tab order while the row wraps. Compare spacing and alignment examples.",
    },
    tips: [
      "Use `gap` to set spacing between items and wrapped rows.",
      "Use `Toolbar` when actions need arrow-key navigation.",
    ],
    accessibility: accessibilityGuides.Inline,
  },
  Stack: {
    use: "Arrange headings, content, fields or sections top to bottom with one shared gap.",
    example: {
      title: "Give a section its vertical rhythm",
      description:
        "Children keep source and tab order while gap replaces their margins. Compare alignment, distribution and nested sections.",
    },
    tips: [
      "Use a wider outer gap and a tighter inner gap to separate sections from their content.",
      "Use `Inline` for rows and `Grid` when items should form columns.",
    ],
    accessibility: accessibilityGuides.Stack,
  },
  Split: {
    use: "Arrange two columns that stack when space is tight.",
    example: {
      title: "Pair primary content with supporting context",
      description:
        "Use equal or weighted columns, then compare the same composition inside narrower parents.",
    },
    tips: [
      "Provide two children, one per column. `Split` sets column widths; content keeps its line-length limit.",
      "Columns stack based on available width. Style each column with `classNames.track`; use `Grid` when the number of items varies.",
    ],
    accessibility: accessibilityGuides.Split,
  },
  SupportingPane: {
    use: "Lay out one main task with supporting context, such as a cart and its order summary, in a framed page.",
    example: {
      title: "Keep the order summary beside the cart",
      description:
        "The aside sits beside main on wide screens and moves below it on narrow ones, in source order.",
    },
    tips: [
      "Name the aside from its visible heading with `asideLabelledBy`.",
      "Start main with the page heading; use `Split` for proportional columns inside a section.",
    ],
    accessibility: accessibilityGuides.SupportingPane,
  },
  Form: {
    use: "Lay out one task, such as checkout, booking or sign-up, as a header, grouped fields and one submit action.",
    example: {
      title: "Book a room in one pass",
      description:
        "Compare a sectioned booking with a short sign-up; actions fill the row on narrow screens.",
    },
    tips: [
      "Put the submit button first in `actions`; other actions use `type='button'` and a quieter variant.",
      "Group related fields with `FormSection`; plain fields work for short forms.",
    ],
    accessibility: accessibilityGuides.Form,
  },
  Settings: {
    use: "Lay out a settings page as headed sections of fields and managed lists, each with its own save.",
    example: {
      title: "Manage notifications and team members",
      description:
        "Section headings sit beside their fields on wide screens and above them on narrow ones.",
    },
    tips: [
      "Wrap each independently saved `FormSection` in its own form; list sections need no form.",
      "Put destructive row actions behind a confirmation dialog.",
    ],
    accessibility: accessibilityGuides.Settings,
  },
  Separator: {
    use: "Divide related content with a horizontal or vertical static rule.",
    example: {
      title: "Separate content groups",
      description: "Compare a native thematic break with a vertical divider in an `Inline` row.",
    },
    tips: [
      "Set `decorative` when the divider repeats an existing visual grouping.",
      "Vertical rules stretch inside `Inline`. `Separator` cannot be resized.",
    ],
    accessibility: accessibilityGuides.Separator,
  },
  Badge: {
    use: "Label a role, category, or version beside the thing it describes. Use `Status` for a state that changes.",
    example: {
      title: "Label a collaborator’s role",
      description:
        "A short role label works alongside a name. Try the tone and appearance controls, then compare case-sensitive identifiers below.",
    },
    tips: [
      "Choose `tone` to support the written label. The text should explain the meaning on its own.",
      "Use `preserveCase` with `mono` for paths and branch names.",
    ],
    accessibility: accessibilityGuides.Badge,
  },
  Button: {
    use: "Use a `Button` to save, submit, or start a task. Use `Link` when the main purpose is navigating to another page.",
    example: {
      title: "Make the next action clear",
      description:
        "Use a specific label, such as Save changes. The `primary` variant marks the main action; `secondary` and `ghost` give supporting actions less emphasis.",
    },
    tips: [
      'Set `type="submit"` to submit a form and `type="button"` for other form actions.',
      'Use `danger` for destructive actions. Give every `size="icon"` button an accessible name.',
    ],
    accessibility: accessibilityGuides.Button,
  },
  Toast: {
    use: "Confirm completed background work without interrupting the current task.",
    example: {
      title: "Keep project notifications together",
      description:
        "One provider owns the message list. Compare overflow, actions and timed dismissal; use F6 to reach notifications.",
    },
    tips: [
      "Mount one `Toast.Viewport` per provider; use `timeout=0` for important messages and time-sensitive actions.",
      "Limit hides older messages while their timers continue. Keep essential results available in the page or a notification history.",
    ],
    accessibility: accessibilityGuides.Toast,
  },
  Callout: {
    use: "Explain something important near the affected content. Add an action when people can resolve the message.",
    example: {
      title: "Explain a decision before people act",
      description:
        "A short title summarizes the issue; the body gives enough context to choose a next step. The actions example shows where a resolution belongs.",
    },
    tips: [
      "Use `attention` to request a response and `warning` to explain a risk.",
      "Write the message first, then choose its tone.",
      "Set `live` when the message changes while someone is using the page.",
    ],
    accessibility: accessibilityGuides.Callout,
  },
  Card: {
    use: "Keep one project, resource, or summary together. `Card` provides a surface; your content supplies its structure and actions.",
    example: {
      title: "Summarize a project",
      description:
        "A heading and short summary make a useful starting point. Compare the plain appearance for rows and the single-link example for navigation.",
    },
    tips: [
      "Use the default `<article>` for a self-contained item, `<div>` for grouping or `<li>` inside a list.",
      'Use `appearance="plain"` when the card needs less visual emphasis.',
    ],
    accessibility: accessibilityGuides.Card,
  },
  Checkbox: {
    use: "Let people select independent options or items. Use `RadioGroup` when exactly one visible choice is allowed.",
    example: {
      title: "Include records in a selection",
      description:
        "The example owns checked state and updates it in `onCheckedChange`. The mixed example shows an aggregate selection that is partly checked.",
    },
    tips: [
      "Store `checked` in your app and update it after the callback.",
      "Use `indeterminate` for a partly selected group and `description` for help text.",
    ],
    accessibility: accessibilityGuides.Checkbox,
  },
  Code: {
    use: "Mark a short command, path, or literal value within a sentence, or render a syntax-highlighted multiline code block with a header, line numbers, and copy action.",
    example: {
      title: "Make literal code easy to read and copy",
      description:
        "Single-line strings stay inline in the surrounding text flow; multiline strings or block props such as `language`, `title`, or `lineNumbers` switch automatically to a framed code block.",
    },
    tips: [
      "Pass multiline strings, `language`, `title`, or `lineNumbers` to render a block listing; set `block={false}` to force inline rendering.",
      "Set language to tsx, ts, css, html, json, or bash for built-in syntax highlighting, diff to mark added and removed lines, or plain to disable token coloring.",
    ],
    accessibility: accessibilityGuides.Code,
  },
  Popover: {
    use: "Reveal supporting controls without leaving the current view. Use `Dialog` for a focused modal task.",
    example: {
      title: "Adjust a view in context",
      description:
        "Open View options to change descriptions and spacing in the activity list. Changes apply immediately; Reset restores defaults and Done dismisses. Controlled demonstrates Save/Cancel editing.",
    },
    tips: [
      "Keep the task short; use Body for fields and Footer for a visible Done or Close action.",
      "Use container for nested themes and `positionerProps` for collision boundaries or custom anchors.",
      "Keep anchor tracking enabled while scrolling. Use `Dialog` or Drawer when the task needs more room.",
    ],
    accessibility: accessibilityGuides.Popover,
  },
  Disclosure: {
    use: "Show optional context or advanced controls in the page without changing navigation.",
    example: {
      title: "Reveal delivery details",
      description:
        "Activate the trigger with Enter or Space. Retained Draft demonstrates keeping an input value through collapse.",
    },
    tips: [
      "Keep essential instructions and errors outside closed content.",
      "Use `Panel` `keepMounted` to retain uncontrolled drafts; controlled values remain application-owned.",
    ],
    accessibility: accessibilityGuides.Disclosure,
  },
  Accordion: {
    use: "Group related supporting details under headings; choose single expansion or multiple independent panels.",
    example: {
      title: "Answer related questions",
      description:
        "Tab between triggers and activate with Enter or Space. Compare Multiple and nested groups.",
    },
    tips: [
      "Give each `Accordion.Item` a stable unique `value` and each `Accordion.Header` the appropriate heading rank through `render`.",
      "Use controlled `value`/`onValueChange` when application state selects open panels; use `multiple` for independent expansion.",
    ],
    accessibility: accessibilityGuides.Accordion,
  },
  Dialog: {
    use: "Keep a short, focused task in context, such as confirming an action or editing a small set of fields.",
    example: {
      title: "Confirm a destructive action",
      description:
        "Open the dialog deliberately, read its description, and cancel with the close action or Escape. The example demonstrates the interaction; your app performs the actual deletion.",
    },
    tips: [
      "Use `title` and `description` on `Dialog.Content`, or compose `Dialog.Title` and `Dialog.Description`, without duplicating them.",
      "Keep submission and error handling in your app; closing a dialog does not save data.",
      'For a drawer, use `Dialog.Content` `layout="drawer"` with `Dialog.Header`, `Dialog.Body` and `Dialog.Footer`; keep actions outside the scrolling `Dialog.Body`.',
    ],
    accessibility: accessibilityGuides.Dialog,
  },
  ConfirmAction: {
    use: "Delete, revoke, reset or otherwise destroy data through one route: a trigger that opens a confirmation, which runs the action only after an explicit second choice.",
    example: {
      title: "Delete a project from a danger zone",
      description:
        "Open the confirmation, read the consequence, then cancel or confirm. A pending deletion blocks dismissal; the failure example keeps the dialog open for retry. Your app performs the actual deletion.",
    },
    tips: [
      "Pass the operation as `onConfirm` and let it throw or reject on failure; never also attach the action to the trigger.",
      "Write the title as the question the action settles, the description as its consequence, and repeat the verb on the confirm button.",
      "When success removes the trigger, set `finalFocus` and remove the row in `onConfirmed`, which runs after the dialog has closed.",
    ],
    accessibility: accessibilityGuides.ConfirmAction,
  },
  FileInput: {
    use: "Choose files, keep the selected list visible, and let people remove individual items before uploading.",
    example: {
      title: "Review files before uploading",
      description:
        "The sample retains a small file list and updates it after removal. Your app owns the `File` objects, acceptance rules, and upload progress.",
    },
    tips: [
      "Give each selected item a stable `id` and update `items` after `onRemove`.",
      "Use `accept` to suggest file types in the picker. Validate files in your app before adding them.",
    ],
    accessibility: accessibilityGuides.FileInput,
  },
  Grid: {
    use: "Arrange related items in responsive columns, fixed column counts, or a single vertical list. `Grid` is layout, not a spreadsheet widget.",
    example: {
      title: "Arrange project summaries",
      description:
        "Cards share the available width and stack as space gets tighter. Compare fixed column counts, minimum item widths, gap presets, and native list semantics.",
    },
    tips: [
      "Use `layout=stack` or `columns=1` for one column, auto for responsive columns, or `columns=2`, 3, or 4 for equal multi-column rows.",
      "Use `minItemWidth` (sm, md, lg), gap (none, sm, md, lg), and align (start, center, end, baseline, stretch) before reaching for custom CSS tokens.",
      "Use `as=ul` or `ol` with `li` children when the collection should announce native list semantics.",
    ],
    accessibility: accessibilityGuides.Grid,
  },
  Heading: {
    use: "Name a page or section with a real heading. Choose its rank from the document outline, then choose its visual size.",
    example: {
      title: "Name a section clearly",
      description:
        "Change `level` to set the document rank and `size` to adjust emphasis. The article example combines headings, text, links, and inline code.",
    },
    tips: [
      "Choose `level` for the document outline. Set visual size separately when needed.",
      "Headings add no margin; set spacing in the parent layout.",
    ],
    accessibility: accessibilityGuides.Heading,
  },
  Input: {
    use: "Collect text with a persistent label, optional help, and a specific error message. Use `NumberField` for stepped quantities.",
    example: {
      title: "Collect an email address",
      description:
        "A visible label stays present while someone types. Compare help and error states, then try the search example’s clear action.",
    },
    tips: [
      "Set `type`, `name`, `autoComplete` and `required` to match the field’s purpose.",
      "Hide editing actions on disabled and read-only fields. The search example returns focus after clearing.",
    ],
    accessibility: accessibilityGuides.Input,
  },
  Kbd: {
    use: "Show how to trigger an action from the keyboard. Your app handles the shortcut.",
    example: {
      title: "Show the shortcut for search",
      description:
        "Compare the Ctrl and Command shortcuts, then try a smaller key for a compact hint.",
    },
    tips: [
      "Pass each key as a separate entry in `keys`, in display order.",
      "Match the shortcut to the platform and give symbols a localized `label`.",
    ],
    accessibility: accessibilityGuides.Kbd,
  },
  CommandPalette: {
    use: "Let people reach any page or action by typing. Use `Combobox` for a form value and `Menu` for a few actions on one control.",
    example: {
      title: "Jump around a project",
      description:
        "Open the palette, type part of a page or action and press Enter. Your app runs the choice.",
    },
    tips: [
      "Bind a global shortcut in your app and drive `open` and `onOpenChange`; keep a visible button too.",
      "Group adjacent pages and actions with `group`. Use `hint` for shortcuts your app handles.",
      "Set `loading` while fetching and remove any results that are no longer safe to run.",
      "Add `keywords` for the words people type that the label does not contain.",
    ],
    accessibility: accessibilityGuides.CommandPalette,
  },
  Stepper: {
    use: "Show where someone is in an ordered, multi-step task. Use `Tabs` for peer sections and `Progress` for one measured value.",
    example: {
      title: "Follow an account setup",
      description:
        "Completed steps link back, the current step is marked and later steps are plain text.",
    },
    tips: [
      "Keep the current step id in your router or application state and pass it as `current`.",
      "Give a step an `href` only when the person can visit it now.",
    ],
    accessibility: accessibilityGuides.Stepper,
  },
  Link: {
    use: "Navigate to a destination with a real anchor. Use `Button` for an action that changes the current interface.",
    example: {
      title: "Give a destination a useful name",
      description:
        "The link keeps a visible underline and inherits the surrounding type size. The in-text example shows how it reads within a sentence.",
    },
    tips: [
      "Use text that explains the destination and provide a real `href`.",
      "Your app handles routing, downloads and wording for links that open a new tab.",
    ],
    accessibility: accessibilityGuides.Link,
  },
  Menu: {
    use: "Put a short list of related actions behind a named trigger. Use `Select` for choosing a field value.",
    example: {
      title: "Keep secondary actions close by",
      description:
        "Open Actions to browse a small menu. Disabled items stay unavailable, and separators group related tasks without becoming extra controls.",
    },
    tips: [
      "Compose `Menu.Trigger`, `Menu.Content`, `Menu.Item` and `Menu.Separator` to keep the built-in popup behavior.",
      "Apply the intended theme to a custom portal `container`.",
    ],
    accessibility: accessibilityGuides.Menu,
  },
  Combobox: {
    use: "Let people filter a longer option list by typing before choosing one or multiple values. Enable multiple for removable selection chips. Use `Select` when a single-choice list is short enough to scan without typing.",
    example: {
      title: "Find a deployment region",
      description:
        "Type to narrow the region list, choose a region with the keyboard or pointer, and clear the selection when needed.",
    },
    tips: [
      "Pass null for an empty single selection; with multiple, pass an array and update it in `onValueChange`.",
      "Multiple mode keeps the filtered list open across choices; use Escape, an outside click, or the toggle to finish.",
      "Multiple mode reuses `MultiSelect` behavior, chip slots, and styling; customize `removeLabel` for chip actions.",
      "Keep `emptyMessage` specific so people know whether no options exist or none match their filter.",
    ],
    accessibility: accessibilityGuides.Combobox,
  },
  MultiSelect: {
    use: "Let people search a longer list and keep multiple selected values visible as removable chips. Use `Checkbox` when every choice should stay visible on the page.",
    example: {
      title: "Assign API permission scopes",
      description:
        "Filter scopes by typing, toggle multiple options in the popup, and remove individual chips with the pointer or keyboard.",
    },
    tips: [
      "Keep option labels concise so multiple chips wrap cleanly inside bounded containers.",
      "The list stays open after choices and retains the filter; dismiss with Escape, an outside click, or the toggle.",
      "Customize `removeLabel` when option labels need extra context in screen reader announcements.",
    ],
    accessibility: accessibilityGuides.MultiSelect,
  },
  NumberField: {
    use: "Collect a numeric quantity that people can type or adjust with steps. Use `Input` for identifiers such as postal codes.",
    example: {
      title: "Count returned stock",
      description:
        "The example owns the count and provides a sensible range and step. Empty and invalid states show how to distinguish no answer from an invalid draft.",
    },
    tips: [
      "Use `null` for an empty value and a positive `step` for increments.",
      "Bounds control stepping. Your app validates typed values and explains errors.",
    ],
    accessibility: accessibilityGuides.NumberField,
  },
  Panel: {
    use: "Organize a section with a heading, content, and related actions. Use `Card` for a simpler self-contained item.",
    example: {
      title: "Keep a work section organized",
      description:
        "Header, body, and footer keep a section readable. Compare the tones, then use the collapsible example when people should be able to hide its body.",
    },
    tips: [
      "Choose `tone` for emphasis and `density` for spacing; a status rail follows the tone.",
      "Enable collapsible before using open, `defaultOpen`, or `Panel.Toggle`.",
      "Set opaque on a panel whose content redraws often; it drops theme glass for a solid fill.",
    ],
    accessibility: accessibilityGuides.Panel,
  },
  Progress: {
    use: "Show completion for a task with a known total. Keep the task name separate from the changing amount.",
    example: {
      title: "Show build progress",
      description:
        "The task label stays stable while `value` changes. The steps example uses `max` and `valueText` for a count rather than a percentage.",
    },
    tips: [
      "Keep `value` between zero and `max`. The default `max` is 100.",
      "Use `valueText` when a count such as “3 of 5 files” explains progress better than a percentage.",
    ],
    accessibility: accessibilityGuides.Progress,
  },
  RadioGroup: {
    use: "Let people choose one value from a small visible set. Use `Select` when a longer list belongs in a dropdown.",
    example: {
      title: "Choose a display density",
      description:
        "Compact and Roomy smoothly change option height, padding and spacing. Reset restores the starting density; reduced motion switches instantly.",
    },
    tips: [
      "Give every item a unique `value` and update the selected value in `onValueChange`.",
      "Segmented choices still behave as radio options; they do not switch associated tab panels.",
    ],
    accessibility: accessibilityGuides.RadioGroup,
  },
  ScrollArea: {
    use: "Keep long logs or activity inside a named, height-limited region. Avoid separate scrolling for ordinary page content.",
    example: {
      title: "Review build output",
      description:
        "`maxHeight` keeps the output from taking over the page. Focus the viewport to scroll with the keyboard as well as with a pointer.",
    },
    tips: [
      "Set `maxHeight` to a CSS length such as `12rem`.",
      "Keep wide content readable and avoid stacking several small scrolling regions.",
    ],
    accessibility: accessibilityGuides.ScrollArea,
  },
  Select: {
    use: "Choose one field value from a dropdown. Use `Menu` for actions and `RadioGroup` for a small set worth showing at once.",
    example: {
      title: "Choose which records to show",
      description:
        "The example stores a string value and uses `null` for the placeholder. Unavailable options and an empty list stay visibly distinct from a valid choice.",
    },
    tips: [
      "Give options unique values and update `value` in `onValueChange`.",
      "The default popup inherits the field’s theme. Apply the theme to any custom portal `container` too.",
    ],
    accessibility: accessibilityGuides.Select,
  },
  Stat: {
    use: "Show a headline number or short value with the label that explains it. Use `Progress` for completion toward a total.",
    example: {
      title: "Make an elapsed time readable",
      description:
        "Keep the label beside the formatted value. Use `display` for one important figure and the row example for related metrics.",
    },
    tips: [
      "Include a unit or time period when it helps explain the number.",
      "Use `md` for groups of related values so they have the same visual weight.",
    ],
    accessibility: accessibilityGuides.Stat,
  },
  Status: {
    use: "Describe a current state such as running, blocked, or complete. Use `Badge` for static metadata.",
    example: {
      title: "Make a work state explicit",
      description:
        "Text carries the meaning; `tone` and an optional icon reinforce it. Compare plain text with a chip when the state needs more separation.",
    },
    tips: [
      "Choose `attention` for “Needs review” and `warning` for a risk such as low storage.",
      'Use `appearance="chip"` for a tinted surface and `compact` for tighter layouts. A chip leads with a dot unless you pass an `icon`.',
      "Set `live` for changing text that should be announced. Static status text does not need it.",
    ],
    accessibility: accessibilityGuides.Status,
  },
  Switch: {
    use: "Turn an immediate preference on or off. Use `Checkbox` for selecting items or choices submitted together later.",
    example: {
      title: "Turn email updates on or off",
      description:
        "The example stores checked state in the app. The control describes the preference consistently while its on/off state changes.",
    },
    tips: [
      "Update checked in `onCheckedChange` and let your app handle saving.",
      "Use `size` ('sm', 'md', 'lg') and `offTone`/`onTone` or `offColor`/`onColor` for bilateral state colors; decorative icon slots should not contain controls.",
    ],
    accessibility: accessibilityGuides.Switch,
  },
  Text: {
    use: "Write readable paragraphs, supporting text, and inline fragments with a consistent type scale.",
    example: {
      title: "Write useful supporting copy",
      description:
        "Choose `size` for hierarchy and `tone` for emphasis. The inline example combines text with meaningful emphasis, a link, and literal code.",
    },
    tips: [
      'Use `as="span"` inside a paragraph and `as="div"` for block children. The default is `<p>`.',
      "`Text` adds no margin; set spacing in the parent layout.",
    ],
    accessibility: accessibilityGuides.Text,
  },
  Textarea: {
    use: "Collect multiline notes, summaries, or configuration payloads with a persistent label and validation feedback. Use `Input` for single-line text.",
    example: {
      title: "Write release notes",
      description: "Type into the textarea or compare helper, error, read-only, and resize states.",
    },
    tips: [
      "Use rows to set the initial height and resize to control whether people can drag-resize the field.",
      "Both native `onChange` and `onValueChange` are supported for controlled forms.",
    ],
    accessibility: accessibilityGuides.Textarea,
  },
  Fieldset: {
    use: "Group related controls into an understandable form section using native `fieldset` and legend semantics.",
    example: {
      title: "Group workspace profile fields",
      description:
        "Related text, multiline, and switch controls share one legend and supporting description.",
    },
    tips: [
      "Use `Fieldset` when several controls answer a shared question or belong to the same settings section; nested `Switch` controls default to the compact `sm` track.",
      "Pass `disabled` on `Fieldset` to lock every descendant control during saving or archival states.",
    ],
    accessibility: accessibilityGuides.Fieldset,
  },
  FormActions: {
    use: "Align submit, reset, and cancel buttons at the footer of a form or section with consistent wrapping.",
    example: {
      title: "Finish a form with clear actions",
      description:
        "Compare end-aligned, divided, and split action rows for settings and editing forms.",
    },
    tips: [
      "Set `type='submit'` on the primary action and `type='button'` or `type='reset'` on secondary actions.",
      "Use `align='between'` when a reset or secondary action sits opposite the primary submit button.",
    ],
    accessibility: accessibilityGuides.FormActions,
  },
  FormSection: {
    use: "Group related fields under a section heading with optional description, section error and actions.",
    example: {
      title: "Save one section at a time",
      description:
        "Compare stacked and split layouts, a section-level error and a locked pending save.",
    },
    tips: [
      "Set `headingLevel` to fit the page outline; the heading also names the group.",
      "Pass `disabled` while saving to lock every field and action in the section.",
    ],
    accessibility: accessibilityGuides.FormSection,
  },
  ErrorSummary: {
    use: "Summarize validation problems at the top of a form after submission and link each message to its field.",
    example: {
      title: "Recover from validation errors",
      description:
        "Select an error link in the form recovery example to move keyboard focus directly to the invalid field.",
    },
    tips: [
      "Pass an empty items array before submission or once errors are resolved; `ErrorSummary` renders nothing when empty.",
      "Focus the `ErrorSummary` `ref` when a submit attempt fails so keyboard and screen-reader users hear the summary first.",
    ],
    accessibility: accessibilityGuides.ErrorSummary,
  },
  Tabs: {
    use: "Switch between peer views that share the same context without leaving the page.",
    example: {
      title: "Inspect release sections",
      description:
        "Use arrow keys or click a tab to switch panels while the active indicator tracks the selected tab.",
    },
    tips: [
      'Use `variant="pill"` for compact view switchers and `variant="line"` for section headers.',
      "Set `keepMounted` on `Tabs.Panel` when inactive panels hold form state or expensive measurements.",
    ],
    accessibility: accessibilityGuides.Tabs,
  },
  Toolbar: {
    use: "Group related actions in a row, such as editing commands. Use normal buttons when actions do not form a coherent group.",
    example: {
      title: "Group editing actions",
      description:
        "A named toolbar keeps related controls together. Use groups and separators to divide tasks without adding extra tab stops.",
    },
    tips: [
      "`Toolbar.Button` uses the shared `Button` style and defaults to `ghost`.",
      "Use `Checkbox` or `RadioGroup` for a choice that stays selected.",
    ],
    accessibility: accessibilityGuides.Toolbar,
  },
  Tooltip: {
    use: "Add an optional, short explanation to an already named control. Put required instructions in visible text.",
    example: {
      title: "Explain an icon action",
      description:
        "Hover or focus the stop action to see a brief hint. The trigger keeps its own accessible name even while the hint is closed.",
    },
    tips: [
      "Use `content` for the hint and `delay` for the hover delay in milliseconds.",
      "Use a themed `container` when the popup belongs to a nested theme.",
    ],
    accessibility: accessibilityGuides.Tooltip,
  },
  Gallery: {
    use: "Lay out a page of image-led items, such as a product catalog, as a header, filters and a list that grows from one to four columns.",
    example: {
      title: "Rebuild a sneaker catalog",
      description:
        "Feature the shop's own model across two columns, filter by brand and search, and recover from no results.",
    },
    tips: [
      "Wrap each item in `Gallery.Item` and give its `Card` a heading; items stretch to the row height.",
      "Keep one image ratio across items so headings line up; use `contain` for products whose edges matter.",
    ],
    accessibility: accessibilityGuides.Gallery,
  },
  PageHeader: {
    use: "Open every screen with one header that names the page, gives brief context, shows its status and holds the page-level actions.",
    example: {
      title: "Name the screen and its next action",
      description:
        "Render the title as the page's `h1`, keep the description to a sentence or two, and end-align one primary action with any secondary actions before it.",
    },
    tips: [
      "Keep one primary `Button` in `actions`; put secondary actions first and move rarely used ones into a `Menu`.",
      "Use `navigation` for a back link or a breadcrumb `nav`, `meta` for status `Badge` content, and `children` for section `Tabs` or filters that belong to the header.",
      "Lower `headingLevel` only when the header introduces a region inside a page that already has an `h1`.",
    ],
    accessibility: accessibilityGuides.PageHeader,
  },
  StatsRow: {
    use: "Summarize a screen or region with a few comparable metrics, such as the key figures at the top of a dashboard.",
    example: {
      title: "Compare a period's key figures",
      description:
        "Give each metric a label, a value with its unit, the change with its sign and the comparison period. Name the list when the screen has more than one row.",
    },
    tips: [
      "Keep units comparable across the row: one currency, one precision and the same period for every change.",
      "Set `trend` for the direction and `tone` for whether it is good news; a rise in refunds is `up` and `negative`.",
      "Use outlined for card surfaces and add a link only when a metric has a detail screen.",
    ],
    accessibility: accessibilityGuides.StatsRow,
  },
  EmptyState: {
    use: "Explain why a collection, search query, or section has no items to show and offer the direct action that populates or recovers it.",
    example: {
      title: "Guide first-run setup or recovery",
      description:
        "Pair a clear heading and explanation with the primary creation, filter-reset, or retry action so people never hit a dead end.",
    },
    tips: [
      "Use `variant='subtle'` for zero-match search or filter results and `tone='danger'` when a section failed to load and can be retried.",
      "Set `headingLevel` to match the surrounding document outline and enable `live` when the empty state appears dynamically.",
    ],
    accessibility: accessibilityGuides.EmptyState,
  },
  Skeleton: {
    use: "Reserve the layout footprint of incoming text, cards, or media while asynchronous content is loading.",
    example: {
      title: "Hold space for incoming content",
      description:
        "Match text lines, avatars, and media blocks to the loaded layout so resolving data does not shift the page.",
    },
    tips: [
      "Wrap real kbui content in `variant='auto'` and leave data-driven fields empty while loading; avatars, buttons, badges, fields, headings and text become placeholders in their own size.",
      "Use `variant='text'` with lines for paragraphs, 'circle' for avatars, 'pill' for status chips, and 'rect' for panels or charts when no content markup exists yet.",
      "Use `animation='pulse'` or 'wave' for quieter background refreshes, and `tone='accent'` to tie placeholders to an accented surface.",
    ],
    accessibility: accessibilityGuides.Skeleton,
  },
  Spinner: {
    use: "Signal an indeterminate wait or busy control when completion percentage is unknown. Use `Progress` when a numeric percentage exists.",
    example: {
      title: "Communicate active background work",
      description:
        "Render a standalone status spinner with a descriptive label or embed a decorative spinner inside a busy submit button.",
    },
    tips: [
      "Pass `decorative` and `tone='current'` when placing `Spinner` inside a `Button` whose label already changes to 'Saving…'.",
      "Set `showLabel` (and optional `appearance='pill'` or `variant='orbit'` | 'dots' | 'bars') when the spinner stands alone in a toolbar, header, or inline status row.",
    ],
    accessibility: accessibilityGuides.Spinner,
  },
};
