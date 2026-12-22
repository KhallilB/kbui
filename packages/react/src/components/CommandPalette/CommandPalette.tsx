import { Autocomplete } from "@base-ui/react/autocomplete";
import { clsx } from "clsx";
import {
  type KeyboardEvent,
  type ReactElement,
  type ReactNode,
  type Ref,
  useId,
  useRef,
  useState,
} from "react";
import type { ClassNames } from "../../utils/kb";
import { useMergeRefs } from "../../utils/useMergeRefs";
import { Dialog, type DialogContentProps } from "../Dialog/Dialog";

/** One page or action offered by the CommandPalette. */
export type CommandPaletteItem = {
  /** Unique, stable id. */
  value: string;
  /** Visible name, and the option's accessible name. */
  label: string;
  /** Second line, read as the option's description. */
  description?: string | undefined;
  /** Decorative icon shown before the label. */
  icon?: ReactNode;
  /** Extra words the default filter matches. */
  keywords?: readonly string[] | undefined;
  /** Shown but never highlighted or selected. */
  disabled?: boolean | undefined;
};

/** Styleable parts of CommandPalette. */
export type CommandPaletteSlot =
  | "backdrop"
  | "field"
  | "input"
  | "list"
  | "item"
  | "icon"
  | "label"
  | "description"
  | "empty";

export type CommandPaletteProps = {
  /** Pages and actions, shown in this order. */
  items: readonly CommandPaletteItem[];
  /** Called with the chosen item just before the palette closes. */
  onSelect: (item: CommandPaletteItem) => void;
  /** Controlled open state. */
  open?: boolean | undefined;
  /** Initial open state when uncontrolled. */
  defaultOpen?: boolean | undefined;
  /** Called when the palette asks to open or close. */
  onOpenChange?: ((open: boolean) => void) | undefined;
  /** Button element that opens the palette. */
  trigger?: ReactElement | undefined;
  /** Accessible name of the dialog, input and list. */
  label?: string | undefined;
  /** Hint shown in the empty input. */
  placeholder?: string | undefined;
  /** Replaces the default case- and accent-insensitive term match. */
  filter?: ((item: CommandPaletteItem, query: string) => boolean) | undefined;
  /** Shown and announced when nothing matches. */
  emptyMessage?: ReactNode;
  /** Name of the screen reader close button. */
  closeLabel?: string | undefined;
  /** Portal target; defaults to document.body. */
  container?: DialogContentProps["container"];
  /** Extra class for the dialog surface. */
  className?: string | undefined;
  /** Extra classes for inner parts, keyed by part. */
  classNames?: ClassNames<CommandPaletteSlot> | undefined;
  /** Ref to the search input. */
  ref?: Ref<HTMLInputElement> | undefined;
};

const fold = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

function matchesQuery(item: CommandPaletteItem, query: string) {
  const text = fold([item.label, item.description, ...(item.keywords ?? [])].join(" "));
  return fold(query)
    .split(/\s+/)
    .every((term) => text.includes(term));
}

// The held key would otherwise click the opener that regains focus, reopening the palette.
function swallowRepeatedEnter(doc: Document) {
  const listen = (event: globalThis.KeyboardEvent) => {
    if (event.type === "keydown" && event.repeat) {
      if (event.key === "Enter") event.preventDefault();
      return;
    }
    doc.removeEventListener("keydown", listen, true);
    doc.removeEventListener("keyup", listen, true);
  };
  doc.addEventListener("keydown", listen, true);
  doc.addEventListener("keyup", listen, true);
}

/** Searchable list of pages and actions in a dialog. Your app binds any global shortcut. */
export function CommandPalette({
  items,
  onSelect,
  open,
  defaultOpen = false,
  onOpenChange,
  trigger,
  label = "Command palette",
  placeholder = "Search pages and actions",
  filter = matchesQuery,
  emptyMessage = "No results",
  closeLabel = "Close",
  container,
  className,
  classNames,
  ref,
}: CommandPaletteProps) {
  const uid = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const mergedRef = useMergeRefs(inputRef, ref);
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen);
  const currentOpen = open ?? uncontrolledOpen;
  const [wasOpen, setWasOpen] = useState(currentOpen);
  const [query, setQuery] = useState("");
  // Reset on opening, not closing, so the exit animation keeps its filtered list.
  if (wasOpen !== currentOpen) {
    setWasOpen(currentOpen);
    if (currentOpen) setQuery("");
  }
  const matches = items.filter((item) => filter(item, query));
  // Disabled rows stay out of Base UI's list, so no key or pointer can reach them.
  const enabled = matches.filter((item) => !item.disabled);
  const hasIcons = items.some((item) => item.icon);

  function changeOpen(next: boolean) {
    if (open === undefined) setUncontrolledOpen(next);
    onOpenChange?.(next);
  }

  function select(item: CommandPaletteItem, detail: number) {
    // A closing popup still takes clicks, and a double click must count once.
    if (!currentOpen || detail > 1) return;
    onSelect(item);
    changeOpen(false);
  }

  function handleKeyDown(
    event: KeyboardEvent<HTMLInputElement> & { preventBaseUIHandler(): void },
  ) {
    const { key, nativeEvent } = event;
    const composing = nativeEvent.isComposing || nativeEvent.keyCode === 229;
    const modified = event.shiftKey || event.ctrlKey || event.altKey || event.metaKey;
    if (key === "Enter" && (composing || event.repeat)) {
      event.preventDefault();
      event.preventBaseUIHandler();
    } else if (key === "Enter") {
      swallowRepeatedEnter(event.currentTarget.ownerDocument);
    } else if ((key === "Home" || key === "End") && !composing && !modified) {
      // Base UI keeps Home and End for the caret and has no highlight setter; hover moves it.
      event.preventDefault();
      event.preventBaseUIHandler();
      const options = listRef.current?.querySelectorAll("[role=option]:not([aria-disabled=true])");
      const option = options?.[key === "Home" ? 0 : options.length - 1];
      option?.dispatchEvent(new MouseEvent("mousemove", { bubbles: true, movementX: 1 }));
      option?.scrollIntoView?.({ block: "nearest" });
    }
  }

  const content = (item: CommandPaletteItem, id: string) => (
    <>
      {hasIcons ? (
        <span aria-hidden="true" className={clsx("kb-commandpalette-icon", classNames?.icon)}>
          {item.icon}
        </span>
      ) : null}
      <span className="kb-commandpalette-text">
        <span id={`${id}-label`} className={clsx("kb-commandpalette-label", classNames?.label)}>
          {item.label}
        </span>
        {item.description ? (
          <span
            id={`${id}-description`}
            className={clsx("kb-commandpalette-description", classNames?.description)}
          >
            {item.description}
          </span>
        ) : null}
      </span>
    </>
  );

  return (
    <Dialog open={currentOpen} onOpenChange={changeOpen}>
      {trigger ? <Dialog.Trigger render={trigger} /> : null}
      <Dialog.Content
        container={container}
        initialFocus={inputRef}
        className={clsx("kb-commandpalette", className)}
        classNames={{ backdrop: classNames?.backdrop ?? "" }}
      >
        <Dialog.Title className="kb-sr-only">{label}</Dialog.Title>
        <Autocomplete.Root
          inline
          open
          mode="none"
          autoHighlight="always"
          keepHighlight
          items={enabled}
          itemToStringValue={(item: CommandPaletteItem) => item.label}
          value={query}
          onValueChange={(next, details) => {
            if (details.reason !== "item-press") setQuery(next);
          }}
        >
          <div
            className={clsx("kb-commandpalette-field", classNames?.field)}
            data-kb-surface="recessed"
          >
            <svg className="kb-commandpalette-search" viewBox="0 0 24 24" aria-hidden="true">
              <path
                d="M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14Zm5 12 4 4"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
            <Autocomplete.Input
              ref={mergedRef}
              aria-label={label}
              placeholder={placeholder}
              enterKeyHint="go"
              onKeyDown={handleKeyDown}
              className={clsx("kb-commandpalette-input", classNames?.input)}
            />
          </div>
          <Autocomplete.List
            ref={listRef}
            aria-label={label}
            className={clsx("kb-commandpalette-list", classNames?.list)}
          >
            {matches.map((item, index) => {
              const id = `${uid}-${index}`;
              const props = {
                "aria-labelledby": `${id}-label`,
                "aria-describedby": item.description ? `${id}-description` : undefined,
                className: clsx("kb-commandpalette-item", classNames?.item),
              };
              return item.disabled ? (
                <div
                  key={item.value}
                  {...props}
                  role="option"
                  tabIndex={-1}
                  aria-disabled="true"
                  aria-selected="false"
                  // Keeps focus in the input.
                  onMouseDown={(event) => event.preventDefault()}
                >
                  {content(item, id)}
                </div>
              ) : (
                <Autocomplete.Item
                  key={item.value}
                  {...props}
                  value={item}
                  onClick={(event) => select(item, event.detail)}
                >
                  {content(item, id)}
                </Autocomplete.Item>
              );
            })}
          </Autocomplete.List>
        </Autocomplete.Root>
        <div role="status" className={clsx("kb-commandpalette-empty", classNames?.empty)}>
          {matches.length === 0 ? emptyMessage : null}
        </div>
        <Dialog.Close className="kb-sr-only" tabIndex={-1}>
          {closeLabel}
        </Dialog.Close>
      </Dialog.Content>
    </Dialog>
  );
}
