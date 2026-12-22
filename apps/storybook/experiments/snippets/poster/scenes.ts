/** Two-plate artwork from the original Press world: `p` is the bright ink, `b` the dark one, `n` is night. */
type Pen = CanvasRenderingContext2D;
type Shape = (pen: Pen) => void;
/** Artwork size; every scene is drawn as two grey plates, one per ink. */
export const ART = { width: 600, height: 640 };
const g0 = (x: Pen, x0: number, y0: number, x1: number, y1: number, ...st: number[]) => {
  const g = x.createLinearGradient(x0, y0, x1, y1);
  for (const [i, a] of st.entries()) g.addColorStop(i / (st.length - 1), `rgb(0 0 0/${a})`);
  return g;
};
const put = (x: Pen, a: number | CanvasGradient, f: Shape) => {
  x.save();
  x.fillStyle = x.strokeStyle = typeof a === "number" ? `rgb(0 0 0/${a})` : a;
  x.beginPath();
  f(x);
  x.fill();
  x.restore();
};
const cut = (x: Pen, f: Shape, a = 1) => {
  x.save();
  x.globalCompositeOperation = "destination-out";
  x.fillStyle = x.strokeStyle = `rgb(0 0 0/${a})`;
  x.beginPath();
  f(x);
  x.fill();
  x.restore();
};
const rect =
    (...r: number[]): Shape =>
    (x) => {
      for (let i = 0; i < r.length; i += 4) x.rect(r[i], r[i + 1], r[i + 2], r[i + 3]);
    },
  disc =
    (a: number, b: number, r: number): Shape =>
    (x) =>
      x.arc(a, b, r, 0, 7),
  poly =
    (...p: number[]): Shape =>
    (x) => {
      x.moveTo(p[0], p[1]);
      for (let i = 2; i < p.length; i += 2) x.lineTo(p[i], p[i + 1]);
      x.closePath();
    };
const both = (p: Pen, b: Pen, a: number, f: Shape) => {
    put(p, a, f);
    put(b, a, f);
  },
  knock = (p: Pen, b: Pen, f: Shape) => {
    cut(p, f);
    cut(b, f);
  };
function bus(p: Pen, b: Pen, X: number, Y: number, s: number) {
  for (const x of [p, b]) {
    x.save();
    x.translate(X, Y);
    x.scale(s, s);
  }
  const body: Shape = (x) => x.roundRect(0, 0, 250, 92, 9);
  knock(p, b, body);
  put(p, 1, body);
  put(b, 0.12, body);
  put(b, 0.95, rect(0, 66, 250, 10));
  for (let i = 0; i < 5; i++) {
    cut(p, rect(14 + i * 37, 14, 31, 32), 0.85);
    put(b, g0(b, 0, 14, 0, 46, 0.75, 0.35), rect(14 + i * 37, 14, 31, 32));
  }
  cut(p, rect(203, 14, 35, 56));
  put(b, 0.55, rect(203, 14, 15.5, 56, 222, 14, 16, 56));
  both(p, b, 1, rect(14, 2, 90, 9));
  for (const c of [52, 196]) {
    both(p, b, 1, disc(c, 92, 19));
    knock(p, b, disc(c, 92, 9));
  }
  put(b, 0.9, rect(-4, 52, 4, 16));
  for (const x of [p, b]) x.restore();
}
const h = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};
export const SCENES = {
  Harbour(p: Pen, b: Pen, n: boolean) {
    const hz = 350;
    p.fillStyle = n ? g0(p, 0, 0, 0, hz, 0.1, 0.25, 0.95) : g0(p, 0, 0, 0, hz, 0.05, 0.25, 0.72);
    p.fillRect(0, 0, ART.width, hz);
    b.fillStyle = n ? g0(b, 0, 0, 0, hz, 1, 0.92, 0.45) : g0(b, 0, 0, 0, hz, 0.62, 0.2, 0);
    b.fillRect(0, 0, ART.width, hz);
    const s = disc(n ? 430 : 396, n ? 150 : 232, n ? 62 : 128);
    knock(p, b, s);
    if (!n) put(p, 1, s);
    if (n) {
      put(b, 0.16, disc(412, 140, 14));
      put(b, 0.12, disc(446, 172, 9));
      for (let i = 0; i < 46; i++)
        knock(p, b, disc(h(i) * ART.width, h(i + 50) * 260, 1.2 + h(i + 9) * 1.8));
    }
    p.fillStyle = g0(p, 0, hz, 0, ART.height, n ? 0.55 : 0.4, 0.05, 0);
    p.fillRect(0, hz, ART.width, ART.height - hz);
    b.fillStyle = g0(b, 0, hz, 0, ART.height, n ? 0.8 : 0.42, n ? 0.95 : 0.72, 1);
    b.fillRect(0, hz, ART.width, ART.height - hz);
    const cx = n ? 430 : 396;
    for (let i = 0; i < 15; i++) {
      const y = hz + 6 + i * i * 1.05 + i * 5,
        w = (n ? 58 : 122) * (1 - i / 19) * (0.72 + 0.45 * h(i * 3)),
        f = rect(cx - w + 18 * (h(i) - 0.5), y, w * 2, 3 + i * 0.75);
      knock(p, b, f);
      if (!n) put(p, 0.95, f);
    }
    for (let i = 0; i < 20; i++) {
      const y = hz + 12 + h(i) * 270;
      cut(b, rect(h(i + 70) * ART.width, y, 30 + h(i + 4) * 58, 3.2 + (y - hz) * 0.011));
    }
    /* breakwater, light and ferry */
    both(p, b, 0.2, poly(0, hz - 8, 190, hz - 4, 214, hz + 16, 0, hz + 26));
    put(b, 1, poly(0, hz - 8, 190, hz - 4, 214, hz + 16, 0, hz + 26));
    const t = poly(64, hz - 6, 74, hz - 176, 108, hz - 176, 118, hz - 6);
    knock(p, b, t);
    put(b, 0.1, t);
    for (let i = 0; i < 3; i++)
      put(
        p,
        1,
        poly(
          71 - i * -0 + -i * 2.2 + 2,
          hz - 128 + i * 44,
          111 + i * 2.2 - 2,
          hz - 128 + i * 44,
          112.5 + i * 2.2,
          hz - 106 + i * 44,
          69.5 - i * 2.2,
          hz - 106 + i * 44,
        ),
      );
    both(p, b, 1, rect(66, hz - 182, 50, 7));
    put(b, 0.9, rect(76, hz - 206, 30, 24));
    cut(b, rect(82, hz - 202, 18, 17));
    put(p, n ? 0.5 : 0.2, rect(82, hz - 202, 18, 17));
    put(b, 1, poly(70, hz - 206, 91, hz - 226, 112, hz - 206));
    if (n) {
      cut(b, poly(100, hz - 198, ART.width, hz - 262, ART.width, hz - 158, 100, hz - 188), 0.55);
    }
    const X = 246,
      Y = hz + 4;
    both(p, b, 1, poly(X, Y, X + 262, Y, X + 232, Y + 44, X + 26, Y + 44));
    put(p, 0, rect(0, 0, 1, 1));
    const d = rect(X + 38, Y - 34, 176, 34, X + 62, Y - 60, 118, 26);
    knock(p, b, d);
    put(b, 0.22, d);
    put(b, 1, rect(X + 92, Y - 96, 26, 36));
    put(p, 1, rect(X + 92, Y - 88, 26, 12));
    for (let i = 0; i < 9; i++) {
      const w = rect(X + 48 + i * 18, Y - 25, 10, 10);
      put(b, n ? 0 : 0.9, w);
      if (n) put(p, 0.55, w);
    }
    for (let i = 0; i < 6; i++) {
      const w = rect(X + 70 + i * 18, Y - 51, 10, 9);
      put(b, n ? 0 : 0.9, w);
      if (n) put(p, 0.55, w);
    }
    cut(b, rect(X + 20, Y + 12, 214, 4));
    cut(p, rect(X + 20, Y + 12, 214, 4));
  },
  Hills(p: Pen, b: Pen, n: boolean) {
    p.fillStyle = n ? g0(p, 0, 0, 0, 420, 0.05, 0.8) : g0(p, 0, 0, 0, 420, 0.0, 0.62);
    p.fillRect(0, 0, ART.width, ART.height);
    b.fillStyle = n ? g0(b, 0, 0, 0, 420, 1, 0.6) : g0(b, 0, 0, 0, 420, 0.5, 0);
    b.fillRect(0, 0, ART.width, 420);
    const s = disc(212, n ? 140 : 214, n ? 56 : 120);
    knock(p, b, s);
    if (!n) put(p, 1, s);
    if (n)
      for (let i = 0; i < 50; i++)
        knock(p, b, disc(h(i) * ART.width, h(i + 50) * 240, 1.1 + h(i + 9) * 1.8));
    const hill =
      (y: number, a: number, f: number, sd: number): Shape =>
      (x) => {
        x.moveTo(0, ART.height);
        for (let i = 0; i <= 60; i++) {
          const u = i / 60;
          x.lineTo(
            u * ART.width,
            y + a * Math.sin(u * f + sd) + a * 0.35 * Math.sin(u * f * 2.7 + sd * 2),
          );
        }
        x.lineTo(ART.width, ART.height);
      };
    [
      [300, 46, 4.2, 0.4, 0.26, 0.3],
      [352, 40, 5.1, 2.2, 0.46, 0.22],
      [410, 34, 3.6, 4, 0.7, 0.16],
    ].forEach(([y, a, f, sd, B1, P1]) => {
      const H = hill(y, a, f, sd);
      knock(p, b, H);
      put(b, n ? Math.min(1, B1 + 0.3) : B1, H);
      put(p, P1, H);
    });
    /* terraces climb the near hill */
    const near: Shape = (x) => {
      x.moveTo(0, ART.height);
      x.lineTo(0, 560);
      x.bezierCurveTo(150, 520, 300, 390, 420, 330);
      x.bezierCurveTo(500, 292, 560, 286, ART.width, 290);
      x.lineTo(ART.width, ART.height);
    };
    knock(p, b, near);
    put(b, g0(b, 0, 300, 0, ART.height, n ? 0.95 : 0.8, 1), near);
    put(p, 0.1, near);
    for (let r = 0; r < 6; r++)
      for (let i = 0; i < 9; i++) {
        const u = i / 9 + r * 0.037,
          X = 170 + u * 440 + r * -22,
          Y = 560 - u * 250 + r * 54 + 14 * h(i + r * 9);
        if (X > ART.width || Y > ART.height + 30) continue;
        const w = 34 + 12 * h(i * 3 + r),
          hh = 38 + 26 * h(i * 7 + r * 2),
          f = rect(X, Y - hh, w, hh);
        knock(p, b, f);
        const k = h(i + r * 13);
        put(p, k > 0.55 ? 0.95 : k > 0.28 ? 0.35 : 0, f);
        put(b, k < 0.28 ? 0.1 : n ? 0.35 : 0.04, f);
        const rf = poly(X - 3, Y - hh, X + w / 2, Y - hh - 17, X + w + 3, Y - hh);
        knock(p, b, rf);
        both(p, b, k > 0.5 ? 1 : 0.0, rf);
        put(b, 1, rf);
        for (let a = 0; a < 2; a++)
          for (let c = 0; c < Math.floor(hh / 20); c++) {
            const q = rect(X + 7 + a * (w - 22), Y - hh + 8 + c * 19, 8, 10);
            cut(p, q);
            if (n) {
              cut(b, q);
              put(p, 0.6, q);
            } else put(b, 0.95, q);
          }
      }
    for (const x of [p, b]) {
      x.save();
      x.strokeStyle = "#000";
      x.lineWidth = 4;
      x.beginPath();
      x.moveTo(-10, 606);
      x.bezierCurveTo(150, 560, 300, 420, 430, 360);
      x.stroke();
      x.restore();
    }
    for (const x of [p, b]) {
      x.save();
      x.translate(334, 415);
      x.rotate(-0.57);
    }
    bus(p, b, -92, -86, 0.74);
    for (const x of [p, b]) x.restore();
    for (let i = 0; i < 7; i++) {
      const X = 20 + i * 26 + 8 * h(i),
        Y = 600 - i * 3,
        t = 34 + 20 * h(i + 3);
      knock(p, b, poly(X - 13, Y, X, Y - t * 1.9, X + 13, Y));
      put(b, 1, poly(X - 13, Y, X, Y - t * 1.9, X + 13, Y));
    }
  },
  City(p: Pen, b: Pen, n: boolean) {
    p.fillStyle = n ? g0(p, 0, 0, 0, 470, 0, 0.35, 1) : g0(p, 0, 0, 0, 470, 0.12, 0.45, 0.85);
    p.fillRect(0, 0, ART.width, ART.height);
    b.fillStyle = n ? g0(b, 0, 0, 0, 470, 1, 0.95, 0.3) : g0(b, 0, 0, 0, 470, 0.45, 0.1, 0);
    b.fillRect(0, 0, ART.width, 470);
    const s = disc(150, n ? 120 : 170, n ? 50 : 92);
    knock(p, b, s);
    if (!n) put(p, 1, s);
    if (n)
      for (let i = 0; i < 44; i++)
        knock(p, b, disc(h(i) * ART.width, h(i + 50) * 230, 1.1 + h(i + 9) * 1.8));
    const tower = (
      X: number,
      Y: number,
      w: number,
      a: number,
      pp: number,
      sd: number,
      cw: number,
    ) => {
      const f = rect(X, Y, w, ART.height - Y);
      knock(p, b, f);
      put(b, a, f);
      put(p, pp, f);
      const s2 = rect(X + w * 0.74, Y, w * 0.26, ART.height - Y);
      put(b, 0.45, s2);
      const c = Math.floor((w * 0.74 - 8) / cw);
      for (let r = 0; r < (560 - Y) / 17; r++)
        for (let i = 0; i < c; i++) {
          const q = rect(X + 7 + i * cw, Y + 12 + r * 17, cw - 5, 9),
            k = h(sd + i * 7 + r * 31);
          if (n) {
            if (k > 0.42) {
              cut(b, q);
              cut(p, q);
              put(p, k > 0.8 ? 0.15 : 0.8, q);
            }
          } else {
            cut(b, q, k > 0.2 ? 1 : 0.4);
            cut(p, q);
            if (k > 0.86) put(p, 0.9, q);
          }
        }
      both(p, b, 1, rect(X - 2, Y - 5, w + 4, 6));
    };
    tower(26, 300, 86, 0.36, 0.2, 1, 13);
    tower(486, 250, 100, 0.4, 0.2, 2, 14);
    tower(372, 180, 96, 0.62, 0.1, 3, 13);
    tower(120, 232, 104, 0.6, 0.12, 4, 15);
    tower(244, 104, 118, 0.88, 0.06, 5, 14);
    both(p, b, 1, rect(300, 58, 4, 48));
    tower(438, 338, 70, 0.92, 0.0, 6, 12);
    tower(58, 396, 84, 0.9, 0.0, 7, 12);
    const v = rect(0, 440, ART.width, 26);
    knock(p, b, v);
    both(p, b, 1, v);
    const u = rect(0, 466, ART.width, ART.height - 466);
    knock(p, b, u);
    put(b, 0.95, u);
    put(p, 0.4, u);
    for (let i = -1; i < 6; i++) {
      const a: Shape = (x) => {
        const X = i * 118 + 30;
        x.moveTo(X, ART.height);
        x.lineTo(X, 548);
        x.arc(X + 46, 540, 46, Math.PI, 0);
        x.lineTo(X + 92, ART.height);
      };
      knock(p, b, a);
      put(p, n ? 0.95 : 0.55, a);
      put(b, n ? 0.35 : 0, a);
    }
    cut(b, rect(0, 448, ART.width, 3));
    cut(p, rect(0, 448, ART.width, 3));
    bus(p, b, 300, 331, 1.0);
  },
};
export type SceneName = keyof typeof SCENES;
