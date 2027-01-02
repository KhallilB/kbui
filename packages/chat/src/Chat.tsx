import type { ReactNode } from "react";
import { ActivityGroup } from "./ActivityGroup";
import { Change } from "./Change";
import { ChatMarker } from "./ChatMarker";
import { Composer } from "./Composer";
import { CoverageRuler } from "./CoverageRuler";
import { EvidenceStrip } from "./EvidenceStrip";
import { ReturnHeader } from "./ReturnHeader";
import { ReviewCard } from "./ReviewCard";
import { Root, type RootProps } from "./Root";
import { SentMessage } from "./SentMessage";
import { Thread, type ThreadProps } from "./Thread";

export interface ChatProps<T>
  extends Omit<RootProps, "children">,
    Omit<ThreadProps<T>, "className" | "label"> {
  readonly header?: ReactNode | undefined;
  readonly footer?: ReactNode | undefined;
  readonly threadLabel?: string | undefined;
}

function ChatBase<T>(p: ChatProps<T>) {
  return (
    <Root
      className={p.className}
      label={p.label}
      touch={p.touch}
      detail={p.detail}
      onCloseDetail={p.onCloseDetail}
      announcement={p.announcement}
    >
      {p.header}
      <Thread {...(p as unknown as ThreadProps<T>)} className={undefined} label={p.threadLabel} />
      {p.footer}
    </Root>
  );
}

export const Chat = Object.assign(ChatBase, {
  Root,
  Thread,
  Composer,
  ActivityGroup,
  ReturnHeader,
  ReviewCard,
  Change,
  EvidenceStrip,
  CoverageRuler,
  SentMessage,
  Marker: ChatMarker,
});
