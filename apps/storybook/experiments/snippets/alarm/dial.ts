import { clamp } from "../../kit/math";
import type { Reading, Sensor } from "./sensors";
import { clockOf } from "./sensors";

/** One shader unit in CSS pixels; the plate is drawn to real size. */
export const UNIT = 100;
const FACE = "'IBM Plex Sans Condensed', sans-serif";
const INK = "#1d1f20";
const RED = "#c8451a";

/** The needle turns below the window, so the scale is a shallow arc. All in shader units. */
export function arcOf(width: number, height: number) {
  const radius = height + 0.24;
  return {
    radius,
    pivot: height + 0.7,
    sweep: Math.min(1, Math.asin(Math.min(0.95, (width / 2 - 0.42) / radius))),
  };
}

const share = (sensor: Sensor, value: number) =>
  clamp((value - sensor.min) / (sensor.max - sensor.min));
/** Needle angle, from straight up. */
export const angleOf = (sensor: Sensor, value: number, sweep: number) =>
  (share(sensor, value) * 2 - 1) * sweep;

export function drawDial(
  canvas: HTMLCanvasElement,
  width: number,
  height: number,
  sensor: Sensor,
  limit: number,
  needle?: number,
) {
  const q = 220;
  canvas.width = Math.round(width * q);
  canvas.height = Math.round(height * q);
  const pen = canvas.getContext("2d");
  if (!pen) return;
  const { radius, pivot, sweep } = arcOf(width, height);
  const x = canvas.width / 2;
  const y = pivot * q;
  const at = (angle: number, r: number) =>
    [x + Math.sin(angle) * r * q, y - Math.cos(angle) * r * q] as const;
  const arc = (r: number, from: number, to: number, weight: number, color: string) => {
    pen.strokeStyle = color;
    pen.lineWidth = weight * q;
    pen.beginPath();
    pen.arc(x, y, r * q, from - Math.PI / 2, to - Math.PI / 2);
    pen.stroke();
  };
  pen.fillStyle = "#efe6cf";
  pen.fillRect(0, 0, canvas.width, canvas.height);
  const stop = angleOf(sensor, limit, sweep);
  arc(radius + 0.085, stop, sweep, 0.17, "#efc3a4");
  arc(radius - 0.075, stop, sweep, 0.08, RED);
  arc(radius, -sweep, sweep, 0.013, INK);
  const minor = (sensor.marks[1] - sensor.marks[0]) / 5;
  const ticks = Math.round((sensor.max - sensor.min) / minor);
  for (let i = 0; i <= ticks; i++) {
    const value = sensor.min + i * minor;
    const labelled = i % 5 === 0;
    const angle = angleOf(sensor, value, sweep);
    pen.strokeStyle = INK;
    pen.lineWidth = (labelled ? 0.02 : 0.011) * q;
    pen.beginPath();
    pen.moveTo(...at(angle, radius));
    pen.lineTo(...at(angle, radius + (labelled ? 0.17 : 0.09)));
    pen.stroke();
    if (!labelled) continue;
    pen.save();
    pen.translate(...at(angle, radius - 0.31));
    pen.rotate(angle);
    pen.font = `600 ${0.2 * q}px ${FACE}`;
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    pen.fillStyle = INK;
    pen.fillText(String(value).replace("-", "−"), 0, 0);
    pen.restore();
  }
  // The limit: a red pointer riding on the outside of the scale.
  pen.fillStyle = RED;
  pen.beginPath();
  pen.moveTo(...at(stop, radius + 0.01));
  pen.lineTo(...at(stop - 0.05, radius + 0.26));
  pen.lineTo(...at(stop + 0.05, radius + 0.26));
  pen.fill();
  if (needle === undefined) return;
  pen.strokeStyle = INK;
  pen.lineWidth = 0.035 * q;
  pen.beginPath();
  pen.moveTo(...at(angleOf(sensor, needle, sweep), 0.2));
  pen.lineTo(...at(angleOf(sensor, needle, sweep), radius + 0.02));
  pen.stroke();
}

export interface Paper {
  day: readonly Reading[];
  sensor: Sensor;
  limit: number;
  rung: readonly number[];
  /** Minute being looked at. */
  at: number;
}

/** Yesterday on chart paper: ink for the reading, red where it went over. */
export function drawPaper(canvas: HTMLCanvasElement, { day, sensor, limit, rung, at }: Paper) {
  const ratio = Math.min(2, devicePixelRatio || 1);
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  const pen = canvas.getContext("2d");
  if (!pen || !width) return;
  if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
  }
  pen.setTransform(ratio, 0, 0, ratio, 0, 0);
  const foot = height - 26;
  const head = 30;
  const X = (minute: number) => 14 + (minute / 1440) * (width - 28);
  const Y = (value: number) => foot - share(sensor, value) * (foot - head);
  pen.fillStyle = "#efe8d3";
  pen.fillRect(0, 0, width, height);
  pen.lineWidth = 1;
  for (let hour = 0; hour <= 24; hour++) {
    pen.strokeStyle = hour % 6 ? "rgb(116 138 112 / 0.22)" : "rgb(116 138 112 / 0.6)";
    pen.beginPath();
    pen.moveTo(X(hour * 60), 0);
    pen.lineTo(X(hour * 60), foot + 4);
    pen.stroke();
  }
  for (let i = 0; i <= 8; i++) {
    pen.strokeStyle = "rgb(116 138 112 / 0.22)";
    pen.beginPath();
    pen.moveTo(0, foot - (i / 8) * (foot - head));
    pen.lineTo(width, foot - (i / 8) * (foot - head));
    pen.stroke();
  }
  pen.font = `600 14px ${FACE}`;
  pen.textAlign = "center";
  pen.fillStyle = "#33403a";
  for (const hour of [0, 6, 12, 18, 24])
    pen.fillText(
      `${String(hour).padStart(2, "0")}:00`,
      clamp(X(hour * 60), 24, width - 24),
      height - 8,
    );

  const trace = () => {
    pen.beginPath();
    for (const { minute, value } of day) pen.lineTo(X(minute), Y(value));
  };
  pen.save();
  pen.beginPath();
  pen.rect(0, 0, width, Y(limit));
  pen.clip();
  trace();
  pen.lineTo(X(1440), foot);
  pen.lineTo(X(0), foot);
  pen.fillStyle = "rgb(200 69 26 / 0.30)";
  pen.fill();
  pen.restore();
  pen.strokeStyle = "#23304f";
  pen.lineWidth = 1.7;
  pen.lineJoin = "round";
  trace();
  pen.stroke();
  pen.strokeStyle = RED;
  pen.lineWidth = 2;
  pen.beginPath();
  pen.moveTo(0, Y(limit));
  pen.lineTo(width, Y(limit));
  pen.stroke();

  let free = Number.NEGATIVE_INFINITY;
  pen.font = `700 14px ${FACE}`;
  for (const minute of rung) {
    const x = X(minute);
    const y = Y(day[minute].value);
    pen.fillStyle = RED;
    pen.beginPath();
    pen.arc(x, y, 6, 0, 7);
    pen.fill();
    const label = Math.min(Math.max(x, 24, free + 46), width - 24);
    pen.beginPath();
    pen.strokeStyle = RED;
    pen.moveTo(label, 22);
    pen.lineTo(x, 34);
    pen.lineTo(x, y);
    pen.stroke();
    pen.fillStyle = "#8f2a08";
    pen.fillText(clockOf(minute), label, 17);
    free = label;
  }
  pen.fillStyle = INK;
  pen.fillRect(X(at) - 1, head - 8, 2, foot - head + 12);
  pen.beginPath();
  pen.arc(X(at), Y(day[at].value), 5, 0, 7);
  pen.fill();
}
