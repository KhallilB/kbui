import components from "virtual:kbui-compact-components";
import { useLayoutEffect, useRef, useState } from "react";

type Component = (typeof components)[number];

export function ComponentBrowser({
  component,
  onSelect,
}: {
  component: Component;
  onSelect: (id: string) => void;
}) {
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <div className="compact-picker">
      <span>Component</span>
      <button
        type="button"
        className="compact-browse"
        ref={trigger}
        aria-label={`Browse components, ${component.name}`}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        <span>{component.name}</span>
        <svg
          aria-hidden="true"
          viewBox="0 0 20 20"
          width="16"
          height="16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
        >
          <circle cx="8.5" cy="8.5" r="5.5" />
          <path d="m13 13 4 4" />
        </svg>
      </button>
      {open && (
        <BrowserDialog
          selected={component.id}
          onSelect={onSelect}
          onClose={() => {
            setOpen(false);
            trigger.current?.focus();
          }}
        />
      )}
    </div>
  );
}

function BrowserDialog({
  selected,
  onSelect,
  onClose,
}: {
  selected: string;
  onSelect: (id: string) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const results = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const matches = components.filter(({ name, group, description }) =>
    `${name} ${group} ${description}`.toLowerCase().includes(needle),
  );
  useLayoutEffect(() => {
    dialog.current?.showModal();
    search.current?.focus();
  }, []);
  return (
    <dialog
      className="component-browser"
      ref={dialog}
      aria-label="Browse components"
      onClose={onClose}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          dialog.current?.close();
        }
      }}
    >
      <div className="browser-header">
        <h2>Browse components</h2>
        <button type="button" className="browser-close" onClick={() => dialog.current?.close()}>
          Close
        </button>
      </div>
      <input
        type="search"
        ref={search}
        aria-label="Search components"
        placeholder="Search components…"
        value={query}
        onChange={(event) => {
          setQuery(event.currentTarget.value);
          if (results.current) results.current.scrollTop = 0;
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" && matches.length) {
            event.preventDefault();
            results.current?.querySelector("button")?.focus();
          }
        }}
      />
      <div className="browser-results" ref={results}>
        {matches.map((entry) => (
          <button
            key={entry.id}
            type="button"
            aria-label={entry.name}
            aria-describedby={`description-${entry.id}`}
            aria-current={entry.id === selected ? "true" : undefined}
            onClick={() => {
              onSelect(entry.id);
              dialog.current?.close();
            }}
          >
            <strong>{entry.name}</strong>
            <span id={`description-${entry.id}`}>{entry.description}</span>
          </button>
        ))}
        {!matches.length && <p role="status">No matching components.</p>}
      </div>
    </dialog>
  );
}
