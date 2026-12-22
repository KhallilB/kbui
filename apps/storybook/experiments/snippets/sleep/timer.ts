import { clamp, snap } from "../../kit/math";

export const SHORTEST = 5;
export const LONGEST = 90;
export const STEP = 5;
/** Hub radius in cm. */
export const HUB = 5;
/** Tape speed in cm a second. */
export const SPEED = 9.5;
/** Area one minute of 35 µm tape takes on a reel, over π, in cm². */
const SPREAD = (SPEED * 60 * 0.0035) / Math.PI;

export const radiusOf = (minutes: number) => Math.sqrt(HUB * HUB + Math.max(0, minutes) * SPREAD);
export const minutesFor = (minutes: number) => clamp(snap(minutes, STEP), SHORTEST, LONGEST);
/** Minutes after turning the reel by hand: a full turn is half an hour. */
export const wind = (from: number, radians: number) =>
  minutesFor(from + (radians / (2 * Math.PI)) * 30);

/** Whole minutes of fading at the end. */
export const fadeOf = (minutes: number) => Math.min(5, Math.ceil(minutes / 3));
/** Volume from 0 to 1; squared, because ears hear a straight line as a sudden drop. */
export const loudness = (left: number, fade: number) => clamp(left / fade) ** 2;

export function inTime(left: number) {
  if (left < 1) {
    const seconds = Math.ceil(left * 60);
    return `${seconds} second${seconds === 1 ? "" : "s"}`;
  }
  const minutes = Math.ceil(left);
  return `${minutes} minute${minutes === 1 ? "" : "s"}`;
}
export const clockAt = (time: number) =>
  new Date(time).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
