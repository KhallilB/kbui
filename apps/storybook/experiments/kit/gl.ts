/** Small WebGL 2 helpers shared by the rendered experiments. */
export type Uniform = number | readonly number[] | Float32Array;
export type Uniforms = Record<string, Uniform>;

export interface Program {
  readonly handle: WebGLProgram;
  set(values: Uniforms): void;
}

const COVER = `#version 300 es
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0.,1.);}`;

export function createProgram(
  gl: WebGL2RenderingContext,
  fragment: string,
  vertex = COVER,
): Program {
  const handle = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type) as WebGLShader;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost())
      throw new Error(gl.getShaderInfoLog(shader) ?? "shader failed to compile");
    gl.attachShader(handle, shader);
  }
  gl.linkProgram(handle);
  if (!gl.getProgramParameter(handle, gl.LINK_STATUS) && !gl.isContextLost())
    throw new Error(gl.getProgramInfoLog(handle) ?? "program failed to link");
  const slots = new Map<string, { at: WebGLUniformLocation; type: number; size: number }>();
  const count = gl.getProgramParameter(handle, gl.ACTIVE_UNIFORMS) as number;
  for (let i = 0; i < count; i++) {
    const info = gl.getActiveUniform(handle, i);
    const at = info && gl.getUniformLocation(handle, info.name);
    if (info && at)
      slots.set(info.name.replace("[0]", ""), { at, type: info.type, size: info.size });
  }
  return {
    handle,
    set(values) {
      for (const [name, value] of Object.entries(values)) {
        const slot = slots.get(name);
        if (!slot) continue;
        if (typeof value === "number") {
          if (slot.type === gl.FLOAT) gl.uniform1f(slot.at, value);
          else gl.uniform1i(slot.at, value);
        } else if (slot.type === gl.FLOAT) gl.uniform1fv(slot.at, value);
        else if (slot.type === gl.FLOAT_VEC2) gl.uniform2fv(slot.at, value);
        else if (slot.type === gl.FLOAT_VEC3) gl.uniform3fv(slot.at, value);
        else gl.uniform4fv(slot.at, value);
      }
    },
  };
}

export function createTarget(
  gl: WebGL2RenderingContext,
  width: number,
  height: number,
  filter: number,
) {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, width, height);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const buffer = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
  return {
    texture,
    buffer,
    dispose() {
      gl.deleteTexture(texture);
      gl.deleteFramebuffer(buffer);
    },
  };
}

/** Single-channel float texture, linear filtered. */
export function createField(gl: WebGL2RenderingContext) {
  const texture = gl.createTexture();
  return {
    texture,
    upload(width: number, height: number, data: Float32Array) {
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, width, height, 0, gl.RED, gl.FLOAT, data);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    },
  };
}

export const NOISE = `
#define PI 3.14159265
#define sat(x) clamp(x,0.,1.)
float h2(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+1.),f.x),f.y);}
float fb2(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n2(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return s;}
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
vec3 aces(vec3 x){const mat3 a=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777),b=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);x=a*x;x=(x*(x+.0245786)-.000090537)/(x*(.983729*x+.4329510)+.238081);return clamp(b*x,0.,1.);}
`;
