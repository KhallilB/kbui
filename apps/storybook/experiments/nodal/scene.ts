import { advanceSprings, createSpring } from "@kb.ui/react/motion";
import { createField, createProgram, NOISE } from "../kit/gl";
import { clamp } from "../kit/math";
import type { SceneView } from "../kit/Scene";
import { edgeOf, fieldOf, planOf, type Room, SIZE, type Spot } from "./room";
import { createSalt, EDGE_SIZE } from "./salt";

const GRAINS = 54_000;
const BENCH = `#version 300 es
precision highp float;uniform vec2 uR;uniform vec4 uBox;uniform sampler2D uEdge,uOld,uAmp;uniform float uMix,uHum,uPx;uniform vec2 uA,uB;uniform vec3 uGrid;out vec4 o;
${NOISE}
float edge(vec2 p){vec2 c=clamp(p,.002,.998);return mix(texture(uOld,c).r,texture(uEdge,c).r,uMix)+length(p-c);}
void main(){
 vec2 f=vec2(gl_FragCoord.x,uR.y-gl_FragCoord.y),p=(f-uBox.xy)/uBox.zw;float px=1./uBox.z;vec2 s=f/uR.y;
 /* bench: one coat of vermilion lacquer, lit from the upper left */
 float glow=smoothstep(1.5,.0,length(s-vec2(.35,.1)));
 vec3 c=mix(vec3(.60,.055,.022),vec3(.83,.100,.040),glow)*(.985+.03*fb2(s*vec2(3.,40.)));
 float d=edge(p);
 /* the plate stands on its post, so its shadow is wide and falls away from the light */
 float e=edge(p-vec2(.030,.042)),e2=edge(p-vec2(.010,.014));
 c*=1.-.58*smoothstep(.055,-.045,e)-.22*smoothstep(.016,-.012,e2);
 if(d<px*1.5){
  vec2 g=vec2(edge(p+vec2(.004,0.))-edge(p-vec2(.004,0.)),edge(p+vec2(0.,.004))-edge(p-vec2(0.,.004)));g=normalize(g+1e-6);
  float a=texture(uAmp,p).r;
  /* blackened steel, brushed one way: a window lies across it as a long soft bar */
  float brush=n2(vec2(p.x*7.+p.y*2.,(p.y-p.x*.28)*620.))*.6+n2(vec2(p.x*22.,(p.y-p.x*.28)*1500.))*.4;
  float bar=exp(-pow((p.x*.55+p.y-.40)/.26,2.))+.35*exp(-pow((p.x*.55+p.y-1.22)/.16,2.));
  vec3 m=vec3(.0105,.0100,.0110)+vec3(.040,.041,.047)*bar*(.72+.5*brush);
  m+=vec3(.020,.020,.024)*a*uHum*(.6+.4*brush);
  /* ground edge: bright where it turns to the light, red where it sees the bench */
  float rim=smoothstep(-.0075,-.0015,d);float up=dot(g,normalize(vec2(-.6,-.8)));
  m=mix(m,vec3(.55,.54,.56)*smoothstep(-.1,1.,up)+vec3(.30,.030,.014)*smoothstep(.2,1.,-up)+.02,rim*.9);
  /* one engraved line every metre, so the floor carries its own scale */
  vec2 l=abs(fract((p-uGrid.xy)/uGrid.z+.5)-.5)*uGrid.z;m+=vec3(.030,.030,.034)*smoothstep(px*1.6,px*.4,min(l.x,l.y));
  /* contact of the speaker and the chair */
  m*=1.-.75*smoothstep(.050,.014,length(p-uA-vec2(.007,.010)));m*=1.-.75*smoothstep(.050,.014,length(p-uB-vec2(.007,.010)));
  c=mix(c,m,smoothstep(px*.7,-px*.7,d));}
 c=pow(sat(c),vec3(1./2.2));c+=(h2(gl_FragCoord.xy)-.5)*.012;o=vec4(c,1.);}`;
const GRAIN_VS = `#version 300 es
precision highp float;layout(location=0) in vec2 aAt;uniform vec2 uR;uniform vec4 uBox;uniform float uSize;out float vTone;
void main(){vec2 f=uBox.xy+aAt*uBox.zw;gl_Position=vec4(f/uR*2.-1.,0.,1.);gl_Position.y*=-1.;float k=fract(float(gl_VertexID)*.6180339);vTone=k;gl_PointSize=uSize*(.72+.62*fract(k*7.));}`;
const GRAIN_FS = `#version 300 es
precision highp float;in float vTone;out vec4 o;
void main(){vec2 q=gl_PointCoord*2.-1.;float r=dot(q,q);if(r>1.)discard;
 /* a salt crystal: one face to the window, one away */
 float lit=.80+.20*smoothstep(.5,-.7,q.x*.6+q.y*.8);vec3 c=mix(vec3(.93,.92,.90),vec3(1.),vTone)*lit*(.84+.16*vTone);float a=smoothstep(1.,.45,r);o=vec4(c*a,a);}`;

export interface Bench {
  room: Room;
  hertz: number;
  speaker: Spot;
  chair: Spot;
  committed: boolean;
  still: boolean;
  /** Counts every change, so equal settings still shake the floor again. */
  pulse: number;
}

const settings = (bench: Bench) =>
  [
    bench.room.width,
    bench.room.depth,
    bench.hertz,
    ...bench.speaker,
    ...bench.chair,
    bench.committed,
    bench.pulse,
  ].join();

export function createNodal(
  canvas: HTMLCanvasElement,
  gl: WebGL2RenderingContext,
  bench: Bench,
  plateBox: () => DOMRect | undefined,
): SceneView {
  const surface = createProgram(gl, BENCH);
  const grain = createProgram(gl, GRAIN_FS, GRAIN_VS);
  const [edgeMap, oldMap, ampMap] = [createField(gl), createField(gl), createField(gl)];
  let room = bench.room;
  const salt = createSalt(GRAINS, edgeOf(room, EDGE_SIZE));
  for (const map of [edgeMap, oldMap]) map.upload(256, 256, edgeOf(room, 256));

  const empty = gl.createVertexArray();
  const grains = gl.createVertexArray();
  const buffer = gl.createBuffer();
  gl.bindVertexArray(grains);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, salt.at, gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  const swap = createSpring(1, [130, 21]);
  let field = fieldOf(bench.room, bench.speaker, bench.hertz);
  ampMap.upload(SIZE, SIZE, field);
  let seen = "";
  let energy = 0;
  let loose = 0.3;
  let dirty = true;
  let hidden = 0;

  function resize() {
    const scale = Math.min(2, devicePixelRatio || 1);
    canvas.width = Math.round(canvas.clientWidth * scale);
    canvas.height = Math.round(canvas.clientHeight * scale);
    dirty = true;
  }

  return {
    resize,
    frame(seconds, still) {
      const now = settings(bench);
      if (now !== seen) {
        seen = now;
        field = fieldOf(bench.room, bench.speaker, bench.hertz, field);
        ampMap.upload(SIZE, SIZE, field);
        energy = 1;
        hidden = bench.committed ? 330 : 110;
        if (bench.room !== room) {
          oldMap.upload(256, 256, edgeOf(room, 256));
          salt.stretch(planOf(room), planOf(bench.room));
          room = bench.room;
          edgeMap.upload(256, 256, edgeOf(room, 256));
          salt.edge = edgeOf(room, EDGE_SIZE);
          salt.pour(false);
          swap.x = 0;
          swap.v = 0;
        }
      }
      const goal = bench.committed ? 0 : 0.17;
      loose = still ? goal : loose + (goal - loose) * (1 - Math.exp(-seconds * 2.6));
      const turning = advanceSprings([swap], seconds, still);
      if (energy > 0.02) {
        // A kept spot rings the floor until the figure is sharp; a proposed one only hums.
        if (still) {
          // Without motion the salt is shaken out of sight and shown once it has landed.
          for (let i = 0; i < 24 && hidden > 0; i++, hidden--)
            salt.shake(field, 0.01 + 0.016 * (hidden / 330), loose);
          if (hidden > 0) return;
          energy = 0;
        } else {
          const hop = bench.committed ? 0.024 : 0.0155;
          for (let i = 0; i < 2; i++) salt.shake(field, hop * Math.min(1, energy * 1.6), loose);
          energy *= Math.exp(-seconds * (bench.committed ? 0.5 : 1.15));
        }
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, salt.at);
        dirty = true;
      }
      const box = plateBox();
      if ((!dirty && !turning) || !box || !canvas.width) return;
      dirty = false;
      const scale = canvas.width / canvas.clientWidth;
      const origin = canvas.getBoundingClientRect();
      const place = [box.left - origin.left, box.top - origin.top, box.width, box.height].map(
        (side) => side * scale,
      );
      const size = [canvas.width, canvas.height];
      const plan = planOf(room);
      const onPlate = ([x, y]: Spot) => [plan.x + x * plan.width, plan.y + y * plan.height];
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.disable(gl.BLEND);
      // biome-ignore lint/correctness/useHookAtTopLevel: WebGL call, not a React hook.
      gl.useProgram(surface.handle);
      [edgeMap, oldMap, ampMap].forEach((map, unit) => {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, map.texture);
      });
      surface.set({
        uR: size,
        uBox: place,
        uEdge: 0,
        uOld: 1,
        uAmp: 2,
        uMix: clamp(swap.x),
        uHum: energy,
        uA: onPlate(bench.speaker),
        uB: onPlate(bench.chair),
        uGrid: [plan.x, plan.y, plan.metre],
      });
      gl.bindVertexArray(empty);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      // biome-ignore lint/correctness/useHookAtTopLevel: WebGL call, not a React hook.
      gl.useProgram(grain.handle);
      grain.set({ uR: size, uBox: place, uSize: Math.max(1.6, (place[2] / 700) * 1.8) });
      gl.bindVertexArray(grains);
      gl.drawArrays(gl.POINTS, 0, GRAINS);
    },
  };
}
