import { clamp } from "./math";

export interface Part {
  readonly id: string;
  readonly min: number;
  /** How readily this part gives way: 0 is fixed, even when it is the one being set. */
  readonly give: number;
}

/** Sets one part and lets the others absorb the change, softest first. The total never moves. */
export function apportion(
  parts: readonly Part[],
  shares: Readonly<Record<string, number>>,
  id: string,
  wanted: number,
): Record<string, number> {
  const others = parts.filter((part) => part.id !== id);
  const self = parts.find((part) => part.id === id);
  const before = shares[id];
  if (!self?.give || before === undefined) return { ...shares };
  const spare = others.reduce(
    (sum, part) => sum + (part.give > 0 ? Math.max(0, shares[part.id] - part.min) : 0),
    0,
  );
  const takers = others.some((part) => part.give > 0);
  const next = clamp(wanted, takers ? self.min : before, before + spare);
  const result = { ...shares, [id]: next };
  let owed = next - before;
  // Growing: take in proportion to softness and what is left. Shrinking: hand back by softness.
  for (let round = 0; round < 12 && Math.abs(owed) > 1e-9; round++) {
    const open = others.filter(
      (part) => part.give > 0 && (owed < 0 || result[part.id] - part.min > 1e-9),
    );
    const weight = (part: Part) =>
      part.give * (owed > 0 ? result[part.id] - part.min : 1 + result[part.id]);
    const total = open.reduce((sum, part) => sum + weight(part), 0);
    if (!total) break;
    let paid = 0;
    for (const part of open) {
      const due = (owed * weight(part)) / total;
      const given = owed > 0 ? Math.min(due, result[part.id] - part.min) : due;
      result[part.id] -= given;
      paid += given;
    }
    owed -= paid;
  }
  return result;
}

/** Rounds every share to `step` while keeping the total exact; `keep` rounds first. */
export function settle(shares: Readonly<Record<string, number>>, step: number, keep?: string) {
  const entries = Object.entries(shares);
  const total = Math.round(entries.reduce((sum, [, share]) => sum + share, 0) / step);
  const units = entries.map(([id, share]) => ({
    id,
    exact: share / step,
    whole: Math.floor(share / step + 1e-6),
  }));
  const kept = units.find((unit) => unit.id === keep);
  if (kept) kept.whole = Math.round(kept.exact);
  let left = total - units.reduce((sum, unit) => sum + unit.whole, 0);
  const order = units
    .filter((unit) => unit !== kept)
    .sort((a, b) => b.exact - b.whole - (a.exact - a.whole));
  for (let i = 0; left !== 0 && order.length; i = (i + 1) % order.length) {
    const direction = Math.sign(left);
    const unit = direction > 0 ? order[i] : order[order.length - 1 - i];
    if (direction < 0 && unit.whole <= 1) {
      if (order.every((candidate) => candidate.whole <= 1)) break;
      continue;
    }
    unit.whole += direction;
    left -= direction;
  }
  return Object.fromEntries(units.map((unit) => [unit.id, unit.whole * step]));
}
