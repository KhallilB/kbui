import { sample } from "./room";

const DISTANCE = 128;
export interface Salt {
  readonly count: number;
  /** x, y per grain, 0 to 1. */
  readonly at: Float32Array;
  /** Shakes every grain once; it hops further where the plate moves more. */
  shake(field: Float32Array, strength: number, loose: number): void;
  /** Pours grains that are off the plate back onto it. */
  pour(everything: boolean): void;
  /** Carries every grain from one floor plan to another, so the figure stretches with the room. */
  stretch(from: Plan, to: Plan): void;
  edge: Float32Array;
}
type Plan = { x: number; y: number; width: number; height: number };

export function createSalt(count: number, edge: Float32Array): Salt {
  const at = new Float32Array(count * 2);
  const onPlate = (x: number, y: number) => {
    const column = Math.floor(x * DISTANCE);
    const row = Math.floor(y * DISTANCE);
    if (column < 0 || row < 0 || column >= DISTANCE || row >= DISTANCE) return false;
    return salt.edge[row * DISTANCE + column] < -0.007;
  };
  const salt: Salt = {
    count,
    at,
    edge,
    shake(field, strength, loose) {
      for (let i = 0; i < count * 2; i += 2) {
        const hop = (sample(field, at[i], at[i + 1]) + loose) * strength;
        if (hop < 1e-5) continue;
        const angle = Math.random() * 6.2832;
        const reach = hop * (0.35 + Math.random());
        const x = at[i] + Math.cos(angle) * reach;
        const y = at[i + 1] + Math.sin(angle) * reach;
        if (!onPlate(x, y)) continue;
        at[i] = x;
        at[i + 1] = y;
      }
    },
    stretch(from, to) {
      for (let i = 0; i < count * 2; i += 2) {
        at[i] = to.x + ((at[i] - from.x) / from.width) * to.width;
        at[i + 1] = to.y + ((at[i + 1] - from.y) / from.height) * to.height;
      }
    },
    pour(everything) {
      for (let i = 0; i < count * 2; i += 2) {
        if (!everything && onPlate(at[i], at[i + 1])) continue;
        for (let tries = 0; tries < 40; tries++) {
          at[i] = Math.random();
          at[i + 1] = Math.random();
          if (onPlate(at[i], at[i + 1])) break;
        }
      }
    },
  };
  salt.pour(true);
  return salt;
}
export const EDGE_SIZE = DISTANCE;
