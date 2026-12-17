import { fragmentSource, type ResinMaterial, vertexSource } from "./shaders";

export const BLEED = 14;
const materials: readonly ResinMaterial[] = ["raised", "flush", "ghost", "dock"];
const uniforms = [
  "size",
  "drawSize",
  "hoverPos",
  "contact",
  "dockOffset",
  "radius",
  "lift",
  "hover",
  "prox",
  "press",
  "dark",
  "persist",
  "dispersion",
  "core",
  "waves[0]",
] as const;
type Uniforms = Record<(typeof uniforms)[number], WebGLUniformLocation | null>;

export type ResinClip = Pick<DOMRectReadOnly, "left" | "top" | "right" | "bottom">;

export interface ResinPaint {
  material: ResinMaterial;
  rect: DOMRectReadOnly;
  radius: number;
  lift: number;
  hover: number;
  prox: number;
  press: number;
  dark: number;
  persist: number;
  dispersion: number;
  core: [number, number, number];
  tracks: [number, number];
  contact: [number, number];
  dockOffset: readonly [number, number];
  waves: Float32Array<ArrayBuffer>;
}

interface Program {
  handle: WebGLProgram;
  position: number;
  uniforms: Uniforms;
}

function compile(gl: WebGLRenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) throw new Error("Could not allocate a resin shader");
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const error = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(error ?? "Could not compile resin shader");
  }
  return shader;
}

function link(gl: WebGLRenderingContext, vertex: WebGLShader, fragment: WebGLShader): Program {
  const program = gl.createProgram();
  if (!program) throw new Error("Could not allocate a resin program");
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const error = gl.getProgramInfoLog(program);
    gl.deleteProgram(program);
    throw new Error(error ?? "Could not link resin program");
  }
  return {
    handle: program,
    position: gl.getAttribLocation(program, "a_position"),
    uniforms: Object.fromEntries(
      uniforms.map((name) => [name, gl.getUniformLocation(program, `u_${name}`)]),
    ) as Uniforms,
  };
}

export function createRenderer(gl: WebGLRenderingContext) {
  const programs = new Map<ResinMaterial, Program>();
  const buffer = gl.createBuffer();
  function dispose() {
    for (const program of programs.values()) gl.deleteProgram(program.handle);
    if (buffer) gl.deleteBuffer(buffer);
  }
  try {
    if (!buffer) throw new Error("Could not allocate resin vertex buffer");
    const vertex = compile(gl, gl.VERTEX_SHADER, vertexSource);
    try {
      for (const material of materials) {
        const fragment = compile(gl, gl.FRAGMENT_SHADER, fragmentSource(material));
        try {
          programs.set(material, link(gl, vertex, fragment));
        } finally {
          gl.deleteShader(fragment);
        }
      }
    } finally {
      gl.deleteShader(vertex);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0, 0, 0, 0);
  } catch {
    dispose();
    return null;
  }

  return {
    dispose,
    clear() {
      gl.disable(gl.SCISSOR_TEST);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.SCISSOR_TEST);
    },
    draw(paint: ResinPaint, width: number, height: number, dpr: number, clip?: ResinClip) {
      const program = programs.get(paint.material);
      if (!program) return;
      const { rect } = paint;
      const x = Math.floor((rect.left - BLEED) * dpr);
      const top = Math.floor((rect.top - BLEED) * dpr);
      const right = Math.ceil((rect.right + BLEED) * dpr);
      const bottom = Math.ceil((rect.bottom + BLEED) * dpr);
      const leftClip = Math.max(0, x, Math.ceil((clip?.left ?? 0) * dpr));
      const rightClip = Math.min(width, right, Math.floor((clip?.right ?? Infinity) * dpr));
      const topClip = Math.max(0, top, Math.ceil((clip?.top ?? 0) * dpr));
      const bottomClip = Math.min(height, bottom, Math.floor((clip?.bottom ?? Infinity) * dpr));
      if (rightClip <= leftClip || bottomClip <= topClip) return;

      gl.viewport(x, height - bottom, right - x, bottom - top);
      gl.scissor(leftClip, height - bottomClip, rightClip - leftClip, bottomClip - topClip);
      // biome-ignore lint/correctness/useHookAtTopLevel: WebGL method.
      gl.useProgram(program.handle);
      gl.enableVertexAttribArray(program.position);
      gl.vertexAttribPointer(program.position, 2, gl.FLOAT, false, 0, 0);
      const u = program.uniforms;
      gl.uniform2f(u.size, rect.width, rect.height);
      gl.uniform2f(u.drawSize, (right - x) / dpr, (bottom - top) / dpr);
      gl.uniform2f(u.hoverPos, ...paint.tracks);
      gl.uniform2f(u.contact, ...paint.contact);
      gl.uniform2f(u.dockOffset, ...paint.dockOffset);
      gl.uniform1f(u.radius, paint.radius);
      gl.uniform1f(u.lift, paint.lift);
      gl.uniform1f(u.hover, paint.hover);
      gl.uniform1f(u.prox, paint.prox);
      gl.uniform1f(u.press, paint.press);
      gl.uniform1f(u.dark, paint.dark);
      gl.uniform1f(u.persist, paint.persist);
      gl.uniform1f(u.dispersion, paint.dispersion);
      gl.uniform3fv(u.core, paint.core);
      gl.uniform4fv(u["waves[0]"], paint.waves);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
  };
}
