import { clamp } from "./math";

/** Next share of a hold. Letting go drains twice as fast as it filled; a finished hold stays. */
export const advanceHold = (share: number, held: boolean, seconds: number, duration: number) =>
  share >= 1 ? 1 : clamp(share + (held ? seconds : -2 * seconds) / duration);
