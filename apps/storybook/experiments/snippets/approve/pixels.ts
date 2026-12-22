/** Sixteen by sixteen pictures of what is being asked about. Dark cells are carved in. */
const INK: Record<string, string> = {
  o: "#231d1a",
  y: "#f5b63c",
  Y: "#fff0bf",
  a: "#c9791c",
  w: "#fbfaf6",
  g: "#c9d2dc",
  r: "#e8492f",
  R: "#ff8f6b",
  b: "#3f86e8",
  s: "#bfe3ff",
  n: "#4e9a51",
  N: "#86c267",
};

export const PICTURES = {
  coin: [
    ".....yyyyyy.....",
    "...yyYYYYYYyy...",
    "..yYYyyyyyyyay..",
    ".yYyyyyyyyyyyay.",
    ".yYyyyyoooooyay.",
    "yYyyyyoooooooyay",
    "yYyyyooyyyyyyyay",
    "yYyooooooooyyyay",
    "yYyyyooyyyyyyyay",
    "yYyooooooooyyyay",
    "yYyyyooyyyyyyyay",
    ".yyyyyoooooooay.",
    ".yayyyyoooooyay.",
    "..yayyyyyyyyay..",
    "...yyaaaaaayy...",
    ".....yyyyyy.....",
  ],
  train: [
    "...wwwwwwwwww...",
    "..wrrrrrrrrrrw..",
    ".wrRRRRRRRRRRrw.",
    ".wrrrrrwwrrrrrw.",
    ".wroooooooooorw.",
    ".wrossooosssorw.",
    ".wrosssossssorw.",
    ".wroooooooooorw.",
    ".wrrrrrrrrrrrrw.",
    ".wrYYrrrrrrYYrw.",
    ".wrYYrrrrrrYYrw.",
    ".wrrrrrrrrrrrrw.",
    ".wggggggggggggw.",
    "..gooooooooooog.",
    "...gg......gg...",
    "..gg........gg..",
  ],
  photos: [
    "....wwwwwwwwwwww",
    "....wggggggggggw",
    "....wggggggggggw",
    ".wwwwwwwwwwwwggw",
    ".wssssssssssswgw",
    ".wsssssssYYssgww",
    ".wsssssssYYssgww",
    ".wssssnssssssgww",
    ".wsssnNnsssssgww",
    ".wssnNNNnsnssgww",
    ".wsnNNNNNnNnsgww",
    ".wnNNNNNNNNNngww",
    ".wnnnnnnnnnnngw.",
    ".wwwwwwwwwwwwww.",
    ".wwwwwwwwwwwwww.",
    "................",
  ],
} as const;
export type Picture = keyof typeof PICTURES;

export function drawPicture(canvas: HTMLCanvasElement, picture: Picture) {
  const pen = canvas.getContext("2d");
  if (!pen) return;
  pen.clearRect(0, 0, 16, 16);
  PICTURES[picture].forEach((row, y) => {
    [...row].forEach((cell, x) => {
      if (!INK[cell]) return;
      pen.fillStyle = INK[cell];
      pen.fillRect(x, y, 1, 1);
    });
  });
}
