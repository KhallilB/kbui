import type { AllotmentPart } from "../kit/Allotment";
import { apportion, settle } from "../kit/apportion";
import { snap } from "../kit/math";

/** Euros. */
export const STEP = 10;
export const PAY = { most: 9900, step: 50 };
export const PARTS: readonly AllotmentPart[] = [
  { id: "rent", label: "Rent", min: 100, give: 0.4 },
  { id: "food", label: "Food", min: 80, give: 0.7 },
  { id: "bills", label: "Bills", min: 40, give: 0.4 },
  { id: "travel", label: "Travel", min: 20, give: 0.8 },
  { id: "fun", label: "Fun", min: 20, give: 2.4 },
  { id: "save", label: "Savings", min: 10, give: 1.4 },
];
export const ROWS = [["rent"], ["food", "bills"], ["travel", "fun", "save"]] as const;
export const START: Readonly<Record<string, number>> = {
  rent: 900,
  food: 360,
  bills: 240,
  travel: 160,
  fun: 340,
  save: 400,
};
export const GOALS = { "Emergency fund": 3000, Holiday: 1200, "House deposit": 20_000 } as const;
export type Goal = keyof typeof GOALS;

const sum = (values: readonly number[]) => values.reduce((all, value) => all + value, 0);

/** The smallest pay that covers every fixed part and every minimum. */
export const leastPay = (
  parts: readonly AllotmentPart[],
  shares: Readonly<Record<string, number>>,
) => sum(parts.map(({ id, give, min }) => (give ? min : shares[id])));

/** Fits the shares to a new pay: the parts that can give take the whole difference. */
export function repay(
  parts: readonly AllotmentPart[],
  shares: Readonly<Record<string, number>>,
  pay: number,
): Record<string, number> {
  const now = sum(Object.values(shares));
  const change = Math.max(snap(pay, STEP), leastPay(parts, shares)) - now;
  // The difference is a part of its own that is squeezed to nothing, or grown from nothing.
  const gap = { id: "gap", min: 0, give: 0 };
  const from = { ...shares, gap: Math.max(0, change) };
  const { gap: _, ...rest } = apportion([...parts, gap], from, "gap", Math.max(0, -change));
  const fixed = Object.fromEntries(parts.filter(({ give }) => !give).map(({ id }) => [id, true]));
  const open = Object.entries(rest).filter(([id]) => !fixed[id]);
  return { ...rest, ...settle(Object.fromEntries(open), STEP) };
}

/** When a goal is met by saving the same amount every month, starting next month. */
export function reachedIn(goal: number, monthly: number, from: Date) {
  const months = Math.ceil(goal / monthly);
  const month = new Date(from.getFullYear(), from.getMonth() + months, 1);
  return { months, month: month.toLocaleDateString("en-GB", { month: "long", year: "numeric" }) };
}

export const euro = (value: number) => `€${Math.round(value).toLocaleString("en-GB")}`;
