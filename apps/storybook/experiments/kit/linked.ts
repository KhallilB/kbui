import { clamp } from "./math";

/** Three values where the first two always multiply to the third. */
export interface Linked<Name extends string> {
  readonly factors: readonly [Name, Name];
  readonly product: Name;
  readonly limits: Readonly<Record<Name, readonly [number, number]>>;
  /** Which value moves when the held one is changed on purpose. */
  readonly gives: Readonly<Record<Name, Name>>;
}
type Values<Name extends string> = Readonly<Record<Name, number>>;

/** Who absorbs a change to `id`, and who stays put. */
function roles<Name extends string>(link: Linked<Name>, held: Name, id: Name) {
  const others = [...link.factors, link.product].filter((name) => name !== id);
  const gives = held === id ? link.gives[id] : others.find((name) => name !== held);
  const [a, b] = others;
  return gives === a ? { gives: a, stays: b } : { gives: b, stays: a };
}

function solve<Name extends string>(link: Linked<Name>, gives: Name, one: number, two: number) {
  return gives === link.product ? one * two : one / two;
}

/** How far `id` can go before the value that absorbs the change hits a limit. */
export function rangeOf<Name extends string>(
  link: Linked<Name>,
  values: Values<Name>,
  held: Name,
  id: Name,
): [number, number] {
  const { gives, stays } = roles(link, held, id);
  const fixed = values[stays];
  const at = link.limits[gives].map((limit) => {
    if (id === link.product) return limit * fixed;
    return gives === link.product ? limit / fixed : fixed / limit;
  });
  const [low, high] = link.limits[id];
  return [clamp(Math.min(...at), low, high), clamp(Math.max(...at), low, high)];
}

/** Changes one value. The held one stays, and the last one makes the sum true again. */
export function relate<Name extends string>(
  link: Linked<Name>,
  values: Values<Name>,
  held: Name,
  id: Name,
  wanted: number,
): Record<Name, number> {
  const { gives, stays } = roles(link, held, id);
  const next = clamp(wanted, ...rangeOf(link, values, held, id));
  const fixed = values[stays];
  const [one, two] = stays === link.product ? [fixed, next] : [next, fixed];
  return { ...values, [id]: next, [gives]: solve(link, gives, one, two) };
}
