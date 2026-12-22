import { clamp } from "../kit/math";

/** Roboto Flex: capital height as a share of the font size. */
const CAPS = 0.711;
const WIDTHS = [25, 50, 75, 100, 125, 151] as const;
const WEIGHTS = [250, 1000] as const;
/** Glyphs stretch this far past the widest cut before the letters start to spread instead. */
const STRETCH = 1.22;

export type Widths = Readonly<Record<number, readonly number[]>>;

/** Word width in ems at each cut of the font. Call after the font has loaded. */
export function measure(word: string): Widths {
  const probe = document.createElement("span");
  probe.textContent = word;
  probe.style.cssText =
    'position:absolute;visibility:hidden;white-space:nowrap;font:400 200px "Roboto Flex",sans-serif;font-optical-sizing:none';
  document.body.append(probe);
  const widths = Object.fromEntries(
    WEIGHTS.map((weight) => [
      weight,
      WIDTHS.map((width) => {
        probe.style.fontVariationSettings = `"wdth" ${width},"wght" ${weight},"opsz" 144`;
        return probe.getBoundingClientRect().width / 200;
      }),
    ]),
  );
  probe.remove();
  return widths;
}

export interface Fit {
  readonly size: number;
  readonly width: number;
  readonly stretch: number;
  readonly spacing: number;
}

/** Chooses the cut that fills a box: width axis first, then a little stretch, then spacing. */
export function fitWord(
  widths: readonly number[],
  letters: number,
  width: number,
  height: number,
): Fit {
  const size = height / CAPS;
  const wanted = width / size;
  let cut: number = WIDTHS[0];
  let natural = widths[0];
  if (wanted >= widths[widths.length - 1]) {
    cut = WIDTHS[WIDTHS.length - 1];
    natural = widths[widths.length - 1];
  } else if (wanted > widths[0]) {
    const above = widths.findIndex((candidate) => candidate >= wanted);
    const share = (wanted - widths[above - 1]) / (widths[above] - widths[above - 1]);
    cut = WIDTHS[above - 1] + (WIDTHS[above] - WIDTHS[above - 1]) * share;
    natural = wanted;
  }
  const stretch = clamp(wanted / natural, 0.05, STRETCH);
  const spacing = letters > 1 ? Math.max(0, wanted / stretch - natural) / (letters - 1) : 0;
  return { size, width: cut, stretch, spacing: spacing * size };
}
