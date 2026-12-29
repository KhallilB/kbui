import type { ReactNode } from "react";
import { ReturnHeader } from "./ReturnHeader";
import { Root, type RootProps } from "./Root";
import { Thread, type ThreadProps } from "./Thread";

export interface ChatProps<T>
  extends Omit<RootProps, "children">,
    Omit<ThreadProps<T>, "className" | "label"> {
  readonly header?: ReactNode | undefined;
  readonly footer?: ReactNode | undefined;
  readonly threadLabel?: string | undefined;
}

function ChatBase<T>(p: ChatProps<T>) {
  const {
    className,
    label,
    touch,
    detail,
    onCloseDetail,
    announcement,
    header,
    footer,
    threadLabel,
    ...thread
  } = p;
  return (
    <Root {...{ className, label, touch, detail, onCloseDetail, announcement }}>
      {header}
      <Thread {...(thread as ThreadProps<T>)} label={threadLabel} />
      {footer}
    </Root>
  );
}

export const Chat = Object.assign(ChatBase, { Root, Thread, ReturnHeader });
