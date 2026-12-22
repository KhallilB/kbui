type Vector = readonly [number, number, number];
const dot = (a: Vector, b: Vector) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vector, b: Vector): Vector => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const unit = (a: Vector): Vector => {
  const length = Math.hypot(...a);
  return [a[0] / length, a[1] / length, a[2] / length];
};

/** One camera for the shader and for anything laid on the walls in HTML. */
export function createCamera(width: number, height: number) {
  const target: Vector = [1.6, 1.52, 1.6];
  const distance = 13;
  const pitch = 0.235;
  const back: Vector = [
    Math.cos(pitch) * Math.SQRT1_2,
    Math.sin(pitch),
    Math.cos(pitch) * Math.SQRT1_2,
  ];
  const eye: Vector = [
    target[0] + back[0] * distance,
    target[1] + back[1] * distance,
    target[2] + back[2] * distance,
  ];
  const forward = unit([-back[0], -back[1], -back[2]]);
  const right = unit(cross(forward, [0, 1, 0]));
  const up = cross(right, forward);
  const focal = Math.min(height / 4.5, width / 8.6) * distance;
  const centre = [width / 2, height * 0.5] as const;
  const project = (point: Vector) => {
    const from: Vector = [point[0] - eye[0], point[1] - eye[1], point[2] - eye[2]];
    const depth = dot(from, forward);
    return [
      centre[0] + (focal * dot(from, right)) / depth,
      centre[1] - (focal * dot(from, up)) / depth,
    ] as const;
  };
  return { eye, forward, right, up, focal, centre, project };
}

/** CSS matrix that lays a `width` by `height` box onto four screen points (clockwise from top left). */
export function layOn(
  width: number,
  height: number,
  corners: readonly (readonly [number, number])[],
) {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = corners;
  const dx1 = x1 - x2;
  const dx2 = x3 - x2;
  const dx3 = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2;
  const dy2 = y3 - y2;
  const dy3 = y0 - y1 + y2 - y3;
  const base = dx1 * dy2 - dx2 * dy1;
  const g = (dx3 * dy2 - dx2 * dy3) / base;
  const h = (dx1 * dy3 - dx3 * dy1) / base;
  const m = [
    (x1 - x0 + g * x1) / width,
    (y1 - y0 + g * y1) / width,
    0,
    g / width,
    (x3 - x0 + h * x3) / height,
    (y3 - y0 + h * y3) / height,
    0,
    h / height,
    0,
    0,
    1,
    0,
    x0,
    y0,
    0,
    1,
  ];
  return `matrix3d(${m.map((value) => value.toFixed(8)).join(",")})`;
}
