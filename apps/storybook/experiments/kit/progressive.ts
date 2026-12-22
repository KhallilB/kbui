import { createProgram, createTarget, NOISE, type Uniforms } from "./gl";

const HEAD = `#version 300 es
precision highp float;precision highp int;
uniform vec2 uR,uJ;uniform float uA,uFr;uniform sampler2D uPrev;out vec4 o;
${NOISE}
vec4 blend(vec3 c){vec3 p=texelFetch(uPrev,ivec2(gl_FragCoord.xy),0).rgb;return vec4(mix(p,min(c,vec3(30.)),uA),1.);}
`;
const OUT = `#version 300 es
precision highp float;uniform sampler2D uT;uniform float uGrain,uTone;out vec4 o;
${NOISE}
void main(){vec3 t=texelFetch(uT,ivec2(gl_FragCoord.xy),0).rgb;vec3 c=pow(uTone>.5?aces(t):sat(t),vec3(1./2.2));c+=(h2(gl_FragCoord.xy)+h2(gl_FragCoord.xy+71.)-1.)*uGrain;o=vec4(c,1.);}`;

function halton(index: number, base: number) {
  let fraction = 1;
  let result = 0;
  for (let i = index; i > 0; i = Math.floor(i / base)) {
    fraction /= base;
    result += fraction * (i % base);
  }
  return result;
}

export interface ProgressiveOptions {
  /** Highest pixels per CSS pixel. */
  maxScale?: number;
  grain?: number;
  /** Still frames averaged before drawing stops. */
  hold?: number;
  /** Film-like tone curve; off keeps saturated colours exactly as given. */
  tone?: boolean;
  /** Share of each new frame while something moves. */
  blend?: number;
  /** Extra shader functions placed before the fragment. */
  library?: string;
}

/** Left, bottom, width and height in CSS pixels. */
export type Patch = readonly [number, number, number, number];

/** A shader that averages frames when still, and stops drawing once the picture is clean. */
export function createProgressive(
  canvas: HTMLCanvasElement,
  gl: WebGL2RenderingContext,
  fragment: string,
  {
    maxScale = 1.5,
    grain = 0.012,
    hold = 40,
    blend = 0.45,
    tone = true,
    library = "",
  }: ProgressiveOptions = {},
) {
  const paint = createProgram(gl, HEAD + library + fragment);
  const output = createProgram(gl, OUT);
  gl.bindVertexArray(gl.createVertexArray());
  let targets: ReturnType<typeof createTarget>[] = [];
  let width = 0;
  let height = 0;
  let stillFrames = 0;
  let count = 0;
  let fresh = true;
  let drawn = "";
  let quality = 1;
  let slow = 0;

  function resize() {
    const scale = Math.min(maxScale, devicePixelRatio || 1) * quality;
    const w = Math.max(2, Math.round(canvas.clientWidth * scale));
    const h = Math.max(2, Math.round(canvas.clientHeight * scale));
    if (w === width && h === height) return;
    width = canvas.width = w;
    height = canvas.height = h;
    for (const target of targets) target.dispose();
    targets = [0, 1].map(() => createTarget(gl, w, h, gl.NEAREST));
    fresh = true;
    stillFrames = 0;
  }

  return {
    /** Share of each new frame while moving; raise it for fast turns to avoid ghosts. */
    blend,
    textures: {} as Record<string, WebGLTexture>,
    /** Uploads a picture under a uniform name; call again to replace it. */
    picture(name: string, source: TexImageSource, smoothed = true) {
      this.textures[name] ??= gl.createTexture();
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.textures[name]);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      const near = smoothed ? gl.LINEAR : gl.NEAREST;
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, near);
      gl.texParameteri(
        gl.TEXTURE_2D,
        gl.TEXTURE_MIN_FILTER,
        smoothed ? gl.LINEAR_MIPMAP_LINEAR : near,
      );
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      if (smoothed) gl.generateMipmap(gl.TEXTURE_2D);
      stillFrames = 0;
    },
    get scale() {
      return width / Math.max(1, canvas.clientWidth);
    },
    resize,
    wake() {
      stillFrames = 0;
    },
    /** Set when nothing may keep moving. */
    still: false,
    /** Forgets the averaged picture; call when the scene jumps instead of moving. */
    restart() {
      fresh = true;
      stillFrames = 0;
    },
    /** `live` patches keep repainting after the rest of the picture has settled. */
    draw(moving: boolean, seconds: number, uniforms: Uniforms, live?: readonly Patch[]) {
      if (!width) return;
      if (this.still) {
        // Reduced motion: values jump, so nothing reports movement. A new value starts a new picture.
        const values = JSON.stringify(uniforms);
        if (!moving && values !== drawn) this.restart();
        drawn = values;
      }
      // Give up sharpness before smoothness when the GPU cannot keep up.
      slow = moving && seconds > 0.024 ? slow + 1 : Math.max(0, slow - 0.5);
      if (slow > 12 && quality > 0.5) {
        quality = Math.max(0.5, quality * 0.82);
        slow = 0;
        resize();
      }
      if (moving) stillFrames = 0;
      const settled = !moving && stillFrames >= hold;
      if (settled && !live) return;
      const [previous, next] = targets;
      count = (count + 1) % 4096;
      const share = fresh ? 1 : moving || settled ? this.blend : 1 / (stillFrames + 2.5);
      if (!moving && !settled) stillFrames++;
      const cover = () => {
        if (!settled || !live) return gl.drawArrays(gl.TRIANGLES, 0, 3);
        const ratio = width / Math.max(1, canvas.clientWidth);
        gl.enable(gl.SCISSOR_TEST);
        for (const [left, bottom, wide, tall] of live) {
          gl.scissor(left * ratio, bottom * ratio, wide * ratio, tall * ratio);
          gl.drawArrays(gl.TRIANGLES, 0, 3);
        }
        gl.disable(gl.SCISSOR_TEST);
      };
      gl.viewport(0, 0, width, height);
      // biome-ignore lint/correctness/useHookAtTopLevel: WebGL call, not a React hook.
      gl.useProgram(paint.handle);
      gl.bindFramebuffer(gl.FRAMEBUFFER, next.buffer);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, previous.texture);
      let unit = 1;
      const samplers: Uniforms = { uPrev: 0 };
      for (const [name, texture] of Object.entries(this.textures)) {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, texture);
        samplers[name] = unit++;
      }
      const i = (count % 32) + 1;
      paint.set({
        uR: [width, height],
        uJ: [halton(i, 2) - 0.5, halton(i, 3) - 0.5],
        uA: share,
        uFr: count,
        ...samplers,
        ...uniforms,
      });
      cover();
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      // biome-ignore lint/correctness/useHookAtTopLevel: WebGL call, not a React hook.
      gl.useProgram(output.handle);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, next.texture);
      output.set({ uT: 0, uGrain: grain, uTone: tone ? 1 : 0 });
      cover();
      targets = [next, previous];
      fresh = false;
    },
  };
}
