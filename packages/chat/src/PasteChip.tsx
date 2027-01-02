import { type DraftPaste, sizeOf } from "@kb.ui/chat-core";

export interface PasteChipProps {
  readonly paste: DraftPaste;
  readonly label?: string | undefined;
  readonly removeLabel?: string | undefined;
  readonly origin?: string | undefined;
  readonly onOpen?: ((paste: DraftPaste) => void) | undefined;
  readonly onRemove?: ((id: string) => void) | undefined;
  readonly className?: string | undefined;
}

const CLOSE_ICON = "m4.5 4.5 7 7m0-7-7 7";

export function PasteChip({
  paste,
  label = "Pasted text",
  removeLabel,
  origin,
  onOpen,
  onRemove,
  className,
}: PasteChipProps) {
  const summary = paste.summary || sizeOf(paste.text);
  return (
    <span className={className ? `kb-chat-chip ${className}` : "kb-chat-chip"}>
      {onOpen ? (
        <button
          type="button"
          className="kb-chat-chip-open"
          data-origin={origin}
          aria-label={`${label}, ${summary}`}
          onClick={() => onOpen(paste)}
        >
          {label}
        </button>
      ) : (
        <span>{label}</span>
      )}
      <span className="kb-chat-id">{summary}</span>
      {onRemove && (
        <button
          type="button"
          aria-label={removeLabel ?? `Remove ${label}`}
          onClick={() => onRemove(paste.id)}
        >
          <svg className="kb-chat-icon" viewBox="0 0 16 16" aria-hidden="true">
            <path d={CLOSE_ICON} />
          </svg>
        </button>
      )}
    </span>
  );
}
