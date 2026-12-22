import type { ReactElement, Ref } from "react";

export type CommandPaletteItem = {
  value: string;
  label: string;
  description?: string | undefined;
  keywords?: readonly string[] | undefined;
  disabled?: boolean | undefined;
};

export type CommandPaletteProps = {
  items: readonly CommandPaletteItem[];
  onSelect: (item: CommandPaletteItem) => void;
  trigger?: ReactElement | undefined;
  open?: boolean | undefined;
  onOpenChange?: ((open: boolean) => void) | undefined;
  filter?: ((item: CommandPaletteItem, query: string) => boolean) | undefined;
  emptyMessage?: string | undefined;
  ref?: Ref<HTMLInputElement> | undefined;
};

export function CommandPalette(_props: CommandPaletteProps) {
  return null;
}
