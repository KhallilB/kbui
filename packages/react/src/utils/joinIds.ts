export function joinIds(...ids: (string | undefined | null)[]) {
  return ids.filter(Boolean).join(" ") || undefined;
}
