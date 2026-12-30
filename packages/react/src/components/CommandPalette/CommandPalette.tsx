import { Autocomplete } from "@base-ui/react/autocomplete";
import { clsx } from "clsx";
import {
  type KeyboardEvent,
  type ReactElement,
  type ReactNode,
  type Ref,
  type UIEvent,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import type { ClassNames } from "../../utils/kb";
import { useMergeRefs } from "../../utils/useMergeRefs";
import type { ComboboxOption, ComboboxProps } from "../Combobox/Combobox";
import { Dialog, type DialogContentProps } from "../Dialog/Dialog";

import { Kbd, type KbdProps } from "../Kbd/Kbd";
import { Spinner } from "../Spinner/Spinner";

/** One page or action offered by the CommandPalette. */
export type CommandPaletteItem = ComboboxOption & {
  /** Adjacent matches with the same group share a heading. */
  group?: string | undefined;
  /** Display keys and the app's equivalent aria-keyshortcuts value. */
  hint?: (Pick<KbdProps, "keys" | "label"> & { shortcut: string }) | undefined;
  /** Second line, read after the label. */
  description?: string | undefined;
  /** Decorative icon shown before the label. */
  icon?: ReactNode;
  /** Extra words the default filter matches. */
  keywords?: readonly string[] | undefined;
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
  | "group"
  | "heading"
  | "hint"
  | "footer"
  | "empty";

export type CommandPaletteProps = Pick<DialogContentProps, "container" | "className"> &
  Pick<ComboboxProps, "open" | "defaultOpen" | "onOpenChange" | "placeholder" | "emptyMessage"> & {
    /** Pages and actions, shown in this order. */
    items: readonly CommandPaletteItem[];
    /** Called with the chosen item just before the palette closes. */
    onSelect: (item: CommandPaletteItem) => void;
    /** Button element that opens the palette. */
    trigger?: ReactElement | undefined;
    /** Accessible name of the dialog, input and list. */
    label?: string | undefined;
    /** Replaces the default case- and accent-insensitive term match. */
    filter?: ((item: CommandPaletteItem, query: string) => boolean) | undefined;
    /** Keep available commands usable while more load. A string replaces the status text. */
    loading?: boolean | string | undefined;
    /** Non-interactive guidance below the results. */
    footer?: ReactNode;
    /** Name of the screen reader close button. */
    closeLabel?: string | undefined;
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
    if (!event.repeat) doc.removeEventListener("keydown", listen, true);
    else if (event.key === "Enter") event.preventDefault();
  };
  doc.addEventListener("keydown", listen, true);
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
  loading,
  footer,
  closeLabel = "Close",
  container,
  className,
  classNames,
  ref,
}: CommandPaletteProps) {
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
  const order = JSON.stringify(enabled.map((item) => item.value));
  const activeRef = useRef<{ value?: string | undefined; order?: string; away?: boolean }>({});

  // Base UI has no highlight setter; hover moves it, and pointermove stops its own scrolling.
  function highlight(index: number, scroll = true) {
    const option = listRef.current?.querySelectorAll("[role=option]:not([aria-disabled=true])")[
      index
    ];
    for (const type of ["pointermove", "mousemove"])
      option?.dispatchEvent(new MouseEvent(type, { bubbles: true, movementX: 1 }));
    if (scroll) option?.scrollIntoView?.({ block: "nearest" });
  }

  // Base UI highlights by position, so Enter would run another item when rows move.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `order` stands for `enabled`.
  useLayoutEffect(() => {
    if (!currentOpen) {
      activeRef.current = {};
      return;
    }
    const found = enabled.findIndex((item) => item.value === activeRef.current.value);
    const index = Math.max(found, 0);
    const away = found >= 0 && activeRef.current.away === true;
    activeRef.current = { value: enabled[index]?.value, order, away };
    highlight(index, !away);
  }, [currentOpen, order, query]);

  // New items must not pull back someone who scrolled away from the active row.
  function handleScroll({ currentTarget: list }: UIEvent<HTMLDivElement>) {
    const row = list.querySelector("[data-highlighted]")?.getBoundingClientRect();
    const view = list.getBoundingClientRect();
    activeRef.current.away = !!row && (row.bottom <= view.top || row.top >= view.bottom);
  }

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
    const { key } = event;
    const composing = event.nativeEvent.isComposing;
    const modified = event.shiftKey || event.ctrlKey || event.altKey || event.metaKey;
    if (key === "Enter" && (composing || event.repeat)) {
      event.preventDefault();
      event.preventBaseUIHandler();
    } else if (key === "Enter") {
      swallowRepeatedEnter(event.currentTarget.ownerDocument);
    } else if (key === "Home" || key === "End") {
      // Native text selection owns modified keys, even while the list is open.
      event.preventBaseUIHandler();
      if (composing || modified) return;
      event.preventDefault();
      highlight(key === "Home" ? 0 : enabled.length - 1);
    }
  }

  const content = (item: CommandPaletteItem) => (
    <>
      {hasIcons ? (
        <span aria-hidden="true" className={clsx("kb-commandpalette-icon", classNames?.icon)}>
          {item.icon}
        </span>
      ) : null}
      <span>
        <span className={clsx("kb-commandpalette-label", classNames?.label)}>{item.label}</span>
        {item.description ? (
          <span className={clsx("kb-commandpalette-description", classNames?.description)}>
            {item.description}
          </span>
        ) : null}
      </span>
      {item.hint ? (
        <Kbd
          keys={item.hint.keys}
          label={item.hint.label}
          size="sm"
          className={clsx("kb-commandpalette-hint", classNames?.hint)}
        />
      ) : null}
    </>
  );

  function option(item: CommandPaletteItem) {
    const props = {
      "aria-keyshortcuts": item.hint?.shortcut,
      className: clsx("kb-commandpalette-item", classNames?.item),
    };
    return item.disabled ? (
      <div key={item.value} {...props} role="option" tabIndex={-1} aria-disabled="true">
        {content(item)}
      </div>
    ) : (
      <Autocomplete.Item
        key={item.value}
        {...props}
        value={item}
        onClick={(event) => select(item, event.detail)}
      >
        {content(item)}
      </Autocomplete.Item>
    );
  }

  const sections: { group: string; rows: CommandPaletteItem[] }[] = [];
  for (const item of matches) {
    const group = item.group?.trim() ?? "";
    const last = sections.at(-1);
    if (last?.group === group) last.rows.push(item);
    else sections.push({ group, rows: [item] });
  }

  return (
    <Dialog open={currentOpen} onOpenChange={changeOpen}>
      {trigger ? <Dialog.Trigger render={trigger} /> : null}
      <Dialog.Content
        container={container}
        initialFocus={inputRef}
        className={clsx("kb-commandpalette", className)}
        classNames={{ backdrop: classNames?.backdrop ?? "" }}
        // Keeps focus in the input.
        onMouseDown={(event) => {
          if (event.target !== inputRef.current) event.preventDefault();
        }}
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
          onValueChange={(next) => {
            activeRef.current.value = undefined;
            setQuery(next);
          }}
          onItemHighlighted={(item: CommandPaletteItem | undefined) => {
            // A changed order reports the row that took the old position.
            if (item && activeRef.current.order === order) activeRef.current.value = item.value;
          }}
        >
          <div
            className={clsx("kb-commandpalette-field", classNames?.field)}
            data-kb-surface="recessed"
          >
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
            onScroll={handleScroll}
            className={clsx("kb-commandpalette-list", classNames?.list)}
          >
            {sections.map(({ group, rows }) => {
              if (!group) return rows.map(option);
              return (
                <Autocomplete.Group
                  key={rows[0]?.value}
                  className={clsx("kb-commandpalette-group", classNames?.group)}
                >
                  <Autocomplete.GroupLabel
                    className={clsx("kb-commandpalette-heading", classNames?.heading)}
                  >
                    {group}
                  </Autocomplete.GroupLabel>
                  {rows.map(option)}
                </Autocomplete.Group>
              );
            })}
          </Autocomplete.List>
        </Autocomplete.Root>
        <div role="status" className={clsx("kb-commandpalette-empty", classNames?.empty)}>
          {loading ? (
            <>
              <Spinner decorative size="sm" /> {loading === true ? "Loading" : loading}
            </>
          ) : matches.length === 0 ? (
            emptyMessage
          ) : null}
        </div>
        {footer != null ? (
          <div className={clsx("kb-commandpalette-footer", classNames?.footer)}>{footer}</div>
        ) : null}
        <Dialog.Close className="kb-sr-only" tabIndex={-1}>
          {closeLabel}
        </Dialog.Close>
      </Dialog.Content>
    </Dialog>
  );
}
