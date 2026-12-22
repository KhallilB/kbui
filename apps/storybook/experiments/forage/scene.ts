import { createProgram, createTarget, NOISE } from "../kit/gl";
import type { SceneView } from "../kit/Scene";
import {
  ALIVE,
  createNetwork,
  type Land,
  type Network,
  SEARCH,
  SETTLE,
  type Spot,
} from "./network";
import { type PipePlan, planPipes } from "./pipes";

export interface Dish {
  land: Land | null;
  /** Changes when the ground itself changed, not just the tap or a bed. */
  version: number;
  spots: readonly Spot[];
  /** Litres a minute from the tap. */
  flow: number;
  pixelsPerMetre: number;
  committed: boolean;
  /** Called once the network has settled, and again while it pulls tight. */
  report(plan: PipePlan): void;
}

const VEIN = `#version 300 es
precision highp float;layout(location=0) in vec4 ends;layout(location=1) in vec2 body;uniform vec2 uS;uniform float uT,uGrow,uK;out vec2 p;flat out vec4 e;flat out float w;
void main(){float v=body.x;w=body.y<0.?-body.y:(v<.025?0.:.5+10.5*pow(v,1.15));w*=body.y<0.?1.:uK;w*=1.+.09*sin(uT*2.3-body.y)*step(0.,body.y);w+=uGrow;
vec2 a=ends.xy,b=ends.zw,d=b-a;float l=length(d);d=l>1e-3?d/l:vec2(1,0);vec2 n=vec2(-d.y,d.x);float r=w+1.5;
vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;p=(c.x<0.?a-d*r:b+d*r)+n*c.y*r;e=ends;if(body.y>=0.&&v<.025)p=vec2(-99);gl_Position=vec4(p/uS*2.-1.,0,1);gl_Position.y*=-1.;}`;
const LAY = `#version 300 es
precision highp float;in vec2 p;flat in vec4 e;flat in float w;uniform float uGain;out vec4 o;
void main(){vec2 d=e.zw-e.xy,q=p-e.xy;float t=clamp(dot(q,d)/max(dot(d,d),1e-4),0.,1.);float r=length(q-d*t)/w;o=vec4(w*pow(max(0.,1.-r*r),.62)*uGain);}`;
const FADE = `#version 300 es
precision highp float;out vec4 o;void main(){o=vec4(0,0,0,.984);}`;
const MELT = `#version 300 es
precision highp float;uniform sampler2D uT;uniform vec2 uD;out vec4 o;
void main(){vec2 u=gl_FragCoord.xy/vec2(textureSize(uT,0));float s=0.,k=0.;for(int i=-4;i<=4;i++){float g=exp(-float(i*i)/6.);s+=g*texture(uT,u+uD*float(i)).r;k+=g;}o=vec4(s/k);}`;
const SHADE = `#version 300 es
precision highp float;precision highp int;uniform sampler2D uH,uTr;uniform vec2 uR,uS;uniform vec4 uPatio;uniform float uKeep,uSlab,uT;out vec4 o;
${NOISE}
vec2 warp;
float H(vec2 u){return texture(uH,u+warp).r;}
float patio(vec2 p){vec2 q=abs(p-uPatio.xy)-uPatio.zw+3.;return length(max(q,0.))+min(max(q.x,q.y),0.)-3.;}
void main(){vec2 u=gl_FragCoord.xy/uR,px=1./uS;vec2 p=vec2(u.x,1.-u.y)*uS;
vec2 q=p*.034;warp=(vec2(n2(q),n2(q+31.))-.5)*9.+(vec2(n2(p*.12),n2(p*.12+17.))-.5)*3.2;warp*=px;
vec3 bg=vec3(.62,.51,.90);bg*=1.08-.34*length((p-uS*vec2(.52,.42))/uS);bg*=.985+.03*fb2(p*.012);
float tr=sat(texture(uTr,u+warp).r*.45);bg=mix(bg,vec3(.80,.70,.84),tr*.62);
float d=patio(p);if(d<30.){
/* slate slabs in half bond: they sit proud while they have to stay whole, and flush when pipes may pass */
bg*=1.-.42*uKeep*smoothstep(15.,-4.,patio(p-vec2(5.,8.)));
vec2 g=(p-uPatio.xy)/uSlab;float row=floor(g.y);g.x+=mod(row,2.)*.5;vec2 cell=vec2(floor(g.x),row),f=abs(fract(g)-.5)*uSlab;
float joint=min(uSlab*.5-f.x,uSlab*.5-f.y);vec3 slab=mix(vec3(.105,.070,.245),vec3(.150,.105,.330),n2(cell*7.3+3.))*(.9+.2*fb2(p*.09+cell*5.));
slab*=mix(.62,1.,smoothstep(.6,2.2,joint));slab+=vec3(.05,.045,.08)*uKeep*smoothstep(3.6,2.2,joint)*smoothstep(1.4,2.4,joint);
bg=mix(bg,mix(mix(bg,slab,.62),slab,uKeep),smoothstep(.8,-.8,d));}
float s=H(u+vec2(-5.,7.)*px)+H(u+vec2(-9.,13.)*px)*.6;bg*=mix(vec3(1),vec3(.50,.36,.55),sat(s*.16));
float h=H(u);float a=smoothstep(.55,1.5,h);
vec2 g=vec2(H(u+vec2(1.3,0)*px)-H(u-vec2(1.3,0)*px),H(u+vec2(0,1.3)*px)-H(u-vec2(0,1.3)*px))/2.6;
vec3 n=normalize(vec3(-g*1.15,1.));vec3 L=normalize(vec3(-.45,.62,.72));
float dif=.55+.55*max(0.,dot(n,L));
vec3 body=mix(vec3(1.,.70,.015),vec3(1.,.44,.0),smoothstep(3.,12.,h));
body=mix(vec3(.72,.27,.0),body,smoothstep(.7,3.,h));
body+=vec3(.20,.13,.0)*pow(max(0.,dot(n,normalize(vec3(.5,-.6,.35)))),2.);
vec3 c=body*dif;float sp=pow(max(0.,dot(reflect(vec3(0,0,-1),n),L)),38.);c+=vec3(1.,.97,.85)*sp*.95*smoothstep(1.6,4.,h);
c=mix(bg,c,a);c=pow(sat(c),vec3(1./2.2));c+=(h2(gl_FragCoord.xy+uT)-.5)*.014;o=vec4(c,1.);}`;

const PER_FRAME = 3;

export function createForage(
  canvas: HTMLCanvasElement,
  gl: WebGL2RenderingContext,
  dish: Dish,
): SceneView {
  const lay = createProgram(gl, LAY, VEIN);
  const fade = createProgram(gl, FADE);
  const melt = createProgram(gl, MELT);
  const shade = createProgram(gl, SHADE);
  const empty = gl.createVertexArray();
  const shape = gl.createVertexArray();
  const buffer = gl.createBuffer();
  gl.bindVertexArray(shape);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  for (const [slot, size, from] of [
    [0, 4, 0],
    [1, 2, 16],
  ]) {
    gl.enableVertexAttribArray(slot);
    gl.vertexAttribPointer(slot, size, gl.FLOAT, false, 24, from);
    gl.vertexAttribDivisor(slot, 1);
  }
  let targets: ReturnType<typeof createTarget>[] = [];
  let trail: ReturnType<typeof createTarget> | null = null;
  let network: Network | null = null;
  let version = -1;
  let data = new Float32Array(0);
  let size = [1, 1];
  let steps = 0;
  let clock = 0;
  let kept = 0;
  let was = "";
  let told = 0;
  let settled = false;
  let short = false;
  let asleep = false;
  let near = new Float32Array(0);
  let fringe = new Float32Array(0);

  function use(
    program: { handle: WebGLProgram },
    target: { buffer: WebGLFramebuffer } | null,
    w: number,
    h: number,
  ) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, target?.buffer ?? null);
    gl.viewport(0, 0, w, h);
    // biome-ignore lint/correctness/useHookAtTopLevel: WebGL call, not a React hook.
    gl.useProgram(program.handle);
  }
  function read(unit: number, texture: WebGLTexture) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texture);
  }

  function fill(net: Network) {
    const { edges, end, vein, x, y, spots } = net;
    const total = edges + spots.length;
    if (data.length !== total * 6) {
      data = new Float32Array(total * 6);
      near = new Float32Array(net.count);
      // A third of the ground beside a vein can carry a capillary; the rest stays bare.
      fringe = Float32Array.from({ length: edges }, (_, e) => {
        const roll = Math.abs(Math.sin(e * 127.1) * 43758.5453) % 1;
        return roll > 0.6 ? roll : 0;
      });
    }
    near.fill(0);
    for (let e = 0; e < edges; e++)
      for (const node of [end[e * 2], end[e * 2 + 1]])
        if (vein[e] > ALIVE && vein[e] > near[node]) near[node] = vein[e];
    for (let round = 0; round < 3; round++)
      for (let e = 0; e < edges; e++) {
        if (!fringe[e]) continue;
        const a = end[e * 2];
        const b = end[e * 2 + 1];
        const passed = Math.max(near[a], near[b]) * 0.66;
        if (passed > near[a]) near[a] = passed;
        if (passed > near[b]) near[b] = passed;
      }
    for (let e = 0; e < edges; e++) {
      const a = end[e * 2];
      const b = end[e * 2 + 1];
      const at = e * 6;
      data[at] = x[a];
      data[at + 1] = y[a];
      data[at + 2] = x[b];
      data[at + 3] = y[b];
      const beside = fringe[e] * Math.min(near[a], near[b]) * 0.56;
      const uneven = 0.86 + 0.3 * Math.sin(a * 2.4) * Math.sin(b * 1.7);
      data[at + 4] = Math.max(vein[e] * uneven, beside);
      data[at + 5] = 20 + Math.hypot(x[a] - size[0] / 2, y[a] - size[1] / 2) * 0.022;
    }
    // Slime pools around the tap and every bed.
    for (const [i, [tx, ty]] of dish.spots.entries())
      data.set([tx - 20, ty, tx + 20, ty, 1, -32], (edges + i) * 6);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    return total;
  }

  function draw(net: Network, { patio, gap = 27 }: Land) {
    const [height, half] = targets;
    if (!trail) return;
    const { width: w, height: h } = canvas;
    const total = fill(net);
    use(fade, trail, w >> 1, h >> 1);
    gl.bindVertexArray(empty);
    gl.enable(gl.BLEND);
    gl.blendEquation(gl.FUNC_ADD);
    gl.blendFunc(gl.ZERO, gl.SRC_ALPHA);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.blendEquation(gl.MAX);
    gl.bindVertexArray(shape);
    // biome-ignore lint/correctness/useHookAtTopLevel: WebGL call, not a React hook.
    gl.useProgram(lay.handle);
    lay.set({
      uS: size,
      uT: clock,
      uGain: 0.5,
      uGrow: 1.5,
      uK: Math.max(0.9, gap / 27),
    });
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, net.edges);
    use(lay, height, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    lay.set({
      uS: size,
      uT: clock,
      uGain: 1,
      uGrow: 0,
      uK: Math.max(0.9, gap / 27),
    });
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, total);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(empty);
    const texel = w / size[0] / 1.5;
    for (const [from, into, direction] of [
      [height, half, [texel / w, 0]],
      [half, height, [0, texel / h]],
    ] as const) {
      use(melt, into, w, h);
      read(0, from.texture);
      melt.set({ uT: 0, uD: direction });
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    use(shade, null, w, h);
    read(0, height.texture);
    read(1, trail.texture);
    shade.set({
      uH: 0,
      uTr: 1,
      uR: [w, h],
      uS: size,
      uPatio: [
        patio.x + patio.width / 2,
        patio.y + patio.height / 2,
        patio.width / 2,
        patio.height / 2,
      ],
      uKeep: kept,
      uSlab: Math.min(patio.width, patio.height) / 3,
      uT: clock,
    });
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  return {
    resize(width, height) {
      size = [width, height];
      const scale = Math.min(1.5, devicePixelRatio || 1);
      canvas.width = Math.max(2, Math.round(width * scale));
      canvas.height = Math.max(2, Math.round(height * scale));
      for (const target of [...targets, trail]) target?.dispose();
      targets = [0, 1].map(() => createTarget(gl, canvas.width, canvas.height, gl.LINEAR));
      trail = createTarget(gl, canvas.width >> 1, canvas.height >> 1, gl.LINEAR);
      asleep = false;
    },
    frame(seconds, still) {
      if (!dish.land || !targets.length) return;
      if (dish.version !== version || !network) {
        network = createNetwork(dish.land);
        version = dish.version;
        network.relax(40);
        steps = 0;
      }
      const now = `${version}${dish.committed}${dish.flow}${dish.spots}`;
      if (now !== was) {
        network.place(dish.spots);
        steps = 0;
        settled = false;
        short = false;
        asleep = false;
        was = now;
      }
      if (asleep) return;
      const habit = dish.committed ? SETTLE : SEARCH;
      let change = 1;
      // Without motion the mould works out of sight, then shows the answer once.
      const until = performance.now() + (still ? 12 : 7);
      const most = still ? 40 : PER_FRAME;
      for (let i = 0; i < most && performance.now() < until && !settled; i++) {
        change = network.step(habit, dish.committed ? 0.11 : 0.07);
        steps++;
      }
      network.relax(still ? 6 : 2);
      // Settled veins still hold detours. Cut one a frame, then let the mould regrow.
      if (dish.committed && !short && (steps > 420 || (steps > 90 && change < 0.0015))) {
        short = !network.shorten();
        if (short) steps = 300;
      }
      const done = steps > (dish.committed ? 420 : 160) && (short || !dish.committed);
      const finished = done && !settled;
      if (done && (dish.committed || still)) settled = true;
      kept += ((dish.land.patio.keep ? 1 : 0) - kept) * (still ? 1 : Math.min(1, seconds * 5));
      told += seconds;
      if (dish.committed && settled && (finished || told > 0.4)) {
        told = 0;
        dish.report(planPipes(network.veins(), dish.land.needs, dish.flow, dish.pixelsPerMetre));
      }
      if (still && !done) return;
      if (still) {
        network.relax(160);
        if (dish.committed)
          dish.report(planPipes(network.veins(), dish.land.needs, dish.flow, dish.pixelsPerMetre));
        asleep = true;
      } else clock += seconds;
      draw(network, dish.land);
    },
    dispose() {
      for (const target of [...targets, trail]) target?.dispose();
      gl.deleteBuffer(buffer);
    },
  };
}
