import { type DraftPaste, sizeOf } from "@kb.ui/chat-core";
import { Button } from "@kb.ui/react";

export interface PasteViewLabels {
  readonly draftLead?: ((summary: string) => string) | undefined;
  readonly sentLead?: ((summary: string) => string) | undefined;
  readonly remove?: string | undefined;
  readonly putInMessage?: string | undefined;
}

export interface PasteViewProps {
  readonly paste: DraftPaste;
  readonly sent?: boolean | undefined;
  readonly onRemove?: ((id: string) => void) | undefined;
  readonly onPutInMessage?: ((id: string) => void) | undefined;
  readonly labels?: PasteViewLabels | undefined;
  readonly className?: string | undefined;
}

export function PasteView({
  paste,
  sent = false,
  onRemove,
  onPutInMessage,
  labels,
  className,
}: PasteViewProps) {
  const summary = paste.summary || sizeOf(paste.text);
  const lead = sent
    ? labels?.sentLead
      ? labels.sentLead(summary)
      : `${summary}. Sent as it is.`
    : labels?.draftLead
      ? labels.draftLead(summary)
      : `${summary}. Goes with your message as it is.`;
  const showActions = !sent && Boolean(onRemove || onPutInMessage);

  return (
    <div className={className ? `kb-chat-paste-view ${className}` : "kb-chat-paste-view"}>
      <p className="kb-chat-pane-lead">{lead}</p>
      {/* biome-ignore lint/a11y/noNoninteractiveTabindex: scrolling pasted text must be keyboard reachable. */}
      <pre className="kb-chat-pasted" tabIndex={0}>
        {paste.text}
      </pre>
      {showActions && (
        <div className="kb-chat-pane-actions">
          {onRemove && (
            <Button variant="ghost" onClick={() => onRemove(paste.id)}>
              {labels?.remove ?? "Remove"}
            </Button>
          )}
          {onPutInMessage && (
            <Button variant="secondary" onClick={() => onPutInMessage(paste.id)}>
              {labels?.putInMessage ?? "Put in message"}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
