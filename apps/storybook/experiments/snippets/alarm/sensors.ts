export interface Reading {
  /** Minutes since midnight. */
  minute: number;
  value: number;
}

/** Times the alarm would have rung: once for each stay above the limit that outlasts the wait. */
export function rings(day: readonly Reading[], limit: number, wait: number) {
  const times: number[] = [];
  let since: number | null = null;
  let rung = false;
  for (const { minute, value } of day) {
    if (value <= limit) {
      since = null;
      rung = false;
      continue;
    }
    since ??= minute;
    if (!rung && minute - since >= wait) {
      times.push(minute);
      rung = true;
    }
  }
  return times;
}

export const clockOf = (minute: number) =>
  `${String(Math.floor(minute / 60) % 24).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;

const bump = (minute: number, start: number, rise: number, fall: number) =>
  minute < start
    ? 0
    : minute < start + rise
      ? (minute - start) / rise
      : Math.exp(-(minute - start - rise) / fall);
const hum = (minute: number, seed: number) =>
  Math.sin(minute * 0.11 + seed) * 0.6 + Math.sin(minute * 0.043 + seed * 2) * 0.4;

export interface Sensor {
  unit: string;
  /** Said after "above". */
  place: string;
  min: number;
  max: number;
  step: number;
  /** Numbers printed on the dial. */
  marks: readonly number[];
  limit: number;
  wait: number;
  /** What a short crossing usually is, and what a long one means. */
  short: string;
  long: string;
  at: (minute: number) => number;
}

/** A sample day for each sensor: harmless short crossings, and one that matters. */
export const SENSORS = {
  Freezer: {
    unit: "°C",
    place: "the freezer",
    min: -30,
    max: 0,
    step: 1,
    marks: [-30, -25, -20, -15, -10, -5, 0],
    limit: -15,
    wait: 10,
    short: "defrosting",
    long: "the door left open",
    at: (minute) => {
      const defrost = [125, 605, 1085].reduce((sum, at) => sum + bump(minute, at, 9, 7), 0);
      return -21 + hum(minute, 1) * 0.5 + defrost * 9 + bump(minute, 1120 + 8, 34, 40) * 15;
    },
  },
  Bedroom: {
    unit: "ppm",
    place: "bedroom CO₂",
    min: 400,
    max: 2000,
    step: 50,
    marks: [400, 800, 1200, 1600, 2000],
    limit: 1200,
    wait: 20,
    short: "people passing through",
    long: "a closed window at night",
    at: (minute) => {
      const night = minute < 420 ? 760 * (1 - Math.exp(-(minute + 90) / 190)) : 0;
      return (
        520 +
        hum(minute, 2) * 26 +
        night * 1.25 +
        bump(minute, 420, 1, 45) * 860 +
        bump(minute, 1230, 12, 9) * 830
      );
    },
  },
  Cellar: {
    unit: "%",
    place: "cellar humidity",
    min: 30,
    max: 100,
    step: 1,
    marks: [30, 40, 50, 60, 70, 80, 90, 100],
    limit: 70,
    wait: 30,
    short: "drying laundry",
    long: "water getting in",
    at: (minute) =>
      57 + hum(minute, 3) * 1.6 + bump(minute, 540, 14, 16) * 21 + bump(minute, 900, 120, 260) * 29,
  },
} as const satisfies Record<string, Sensor>;
export type SensorName = keyof typeof SENSORS;

export const yesterday = (sensor: Sensor): Reading[] =>
  Array.from({ length: 1440 }, (_, minute) => ({ minute, value: sensor.at(minute) }));

/** Every stay above the limit, rung or not. */
export function crossings(day: readonly Reading[], limit: number) {
  return rings(day, limit, 0);
}
