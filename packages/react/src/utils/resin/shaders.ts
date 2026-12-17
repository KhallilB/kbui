export type ResinMaterial = "raised" | "flush" | "ghost" | "dock";

export const vertexSource = `
attribute vec2 a_position;
varying vec2 v_uv;
void main() {
  gl_Position = vec4(a_position, 0.0, 1.0);
  v_uv = a_position * 0.5 + 0.5;
}
`;

export function fragmentSource(material: ResinMaterial): string {
  return `
precision mediump float;
#define ${material.toUpperCase()}
varying vec2 v_uv;
uniform vec2 u_size, u_drawSize, u_hoverPos, u_contact, u_dockOffset;
uniform float u_radius, u_lift, u_hover, u_press, u_dark, u_persist, u_dispersion;
uniform vec3 u_core;
uniform vec4 u_waves[4];

float box(vec2 p, vec2 halfBox, float r) {
  r = min(r, min(halfBox.x, halfBox.y));
  vec2 q = abs(p) - halfBox + r;
  return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
}

float smoothTanh(float x) {
  float e = exp(-2.0 * x);
  return (1.0 - e) / (1.0 + e);
}

float smin(float a, float b, float k) {
  float h = max(k - abs(a - b), 0.0) / k;
  return min(a, b) - h * h * k * 0.25;
}

float face(vec2 p, vec2 halfBox) {
  float distance = box(p, halfBox, u_radius);
#ifdef DOCK
  if (length(u_dockOffset) > 0.01) {
    vec2 shift = clamp(u_dockOffset, -halfBox, halfBox) * 0.5;
    vec2 lobe = max(halfBox - abs(shift), vec2(0.5));
    distance = smin(box(p + shift, lobe, u_radius), box(p - shift, lobe * 0.92, u_radius), 8.0);
  }
#endif
  return distance;
}

vec3 studio(vec3 ray) {
  float y = dot(ray.xy, vec2(0.17365, 0.98481));
  float softbox = 1.0 - smoothstep(-0.50, -0.04, y);
  float horizon = (y - 0.10) * 4.0;
  vec3 sky = mix(vec3(0.98, 0.99, 1.0), vec3(0.86, 0.91, 1.0), u_dark);
  vec3 card = mix(vec3(0.24, 0.28, 0.36), vec3(0.04, 0.06, 0.10), u_dark);
  vec3 desk = u_core * 0.74 + vec3(0.19, 0.13, 0.08);
  vec3 env = mix(vec3(0.54, 0.58, 0.64), sky, softbox);
  env = mix(env, card, exp(-horizon * horizon) * 0.65);
  return mix(env, desk, smoothstep(0.16, 0.78, y) * 0.76);
}

float waves(vec2 surface, float zDown) {
  float sum = 0.0;
  for (int i = 0; i < 4; ++i) {
    vec4 w = u_waves[i];
    if (w.w > 0.001) {
      vec2 origin = (w.xy - 0.5) * u_size;
#ifdef RAISED
      origin.y += u_lift - 1.4;
#endif
      float r3D = length(surface - origin) + zDown * 2.4;
      float phase = (r3D - w.z * 185.0) * 0.085;
      float fade = exp(-w.z * 2.1 / max(u_persist, 0.4)) * exp(-r3D * 0.004);
      fade *= 1.0 - smoothstep(u_persist, u_persist * 1.45, w.z);
      sum -= sin(phase * 1.85) * exp(-phase * phase * 0.55) * fade * w.w * 0.16;
    }
  }
  return sum;
}

float heightAt(vec2 p, vec2 halfBox) {
  float d = face(p, halfBox);
  float inside = max(0.0, -d);
  float plateau = smoothTanh(inside / 6.8);
  vec2 contact = (u_contact - 0.5) * u_size;
  float dent = length(p - contact) / clamp(min(u_size.x,u_size.y) * 0.64, 16.0, 44.0);
  return plateau + exp(-abs(d) * 0.35) * u_hover * 0.12
       - exp(-dent * dent * 1.95) * 0.28 * u_press + waves(p, 0.0);
}

float coverage(float d) {
  return 1.0 - smoothstep(-0.75, 0.75, d);
}

vec4 over(vec4 below, vec3 color, float alpha) {
  return vec4(clamp(color, 0.0, 1.0) * alpha, alpha) + below * (1.0 - alpha);
}

void main() {
  vec2 p = vec2(v_uv.x - 0.5, 0.5 - v_uv.y) * u_drawSize;
  vec2 halfBox = max(u_size * 0.5 - 0.5, vec2(0.5));
  float deskY = 0.0;
#if defined(RAISED) || defined(DOCK)
  deskY = 1.4;
#endif
  float topY = deskY - u_lift;
  vec2 top = p - vec2(0.0, topY);
  float d = face(top, halfBox);
  float dDesk = face(p - vec2(0.0, deskY), halfBox);
  vec4 color = vec4(0.0);

#ifdef RAISED
  float wave = waves(top, 0.0);
  vec3 waveTint = wave > 0.0 ? mix(u_core, vec3(1.0), 0.65) : u_core * 0.46;
#endif

#if defined(RAISED) || defined(DOCK)
  float shadow = exp(-max(dDesk,0.0) / (2.5 + u_lift)) * mix(0.25, 0.53, u_dark);
  shadow *= 1.0 - smoothstep(6.0, 10.0, dDesk);
  color = over(color, vec3(0.04, 0.06, 0.10), shadow);
#ifdef RAISED
  float outside = min(d, dDesk);
  float spill = smoothstep(0.0, 1.5, outside) * (1.0 - smoothstep(3.0, 13.0, outside));
  color = over(color, waveTint, min(abs(wave) * 4.0, 0.48) * spill);
#endif
  float column = face(p - vec2(0.0, (topY + deskY) * 0.5), halfBox + vec2(0.0, u_lift * 0.5));
  float wall = coverage(column);
  if (wall > 0.0) {
    float zDown = max(0.0, d);
    vec2 shoulder = clamp(top, -halfBox, halfBox);
    float slope = waves(shoulder, max(0.0, zDown - 0.8)) - waves(shoulder, zDown + 0.8);
    vec3 wallColor = u_core * (0.75 + 0.23 * exp(-zDown)) + vec3(slope * 3.5);
    color = over(color, wallColor, wall);
  }
#endif

#ifdef FLUSH
  float pocket = coverage(dDesk - 1.0);
  color = over(color, u_core * (0.70 - 0.12 * u_press), pocket);
#endif

  float alpha = coverage(d);
  if (alpha > 0.0) {
    vec2 gradient = vec2(
      heightAt(top - vec2(1.0, 0.0), halfBox) - heightAt(top + vec2(1.0, 0.0), halfBox),
      heightAt(top - vec2(0.0, 1.0), halfBox) - heightAt(top + vec2(0.0, 1.0), halfBox)
    );
    vec2 hoverTilt = (u_hoverPos - 0.5) * u_hover * (1.0 - u_press) * 0.22;
    vec3 normal = normalize(vec3(gradient * 3.8 + hoverTilt, 1.0));
    vec3 ray = reflect(vec3(0.0, 0.0, -1.0), normal);
    float graze = 1.0 - normal.z;
    float fresnel = 0.04 + 0.96 * pow(graze, 5.0);
    vec3 env = studio(ray);
    vec3 red = studio(ray + vec3(0.045,-0.024,0.0));
    vec3 blue = studio(ray - vec3(0.045,-0.024,0.0));
    env = mix(env, vec3(red.r, env.g, blue.b), graze * graze * u_dispersion);
    vec3 coat = mix(u_core, env, fresnel);
#ifdef RAISED
    coat = mix(coat, waveTint, min(abs(wave) * 2.8, 0.45));
#endif
#ifdef FLUSH
    coat = mix(coat, studio(normal), graze * 0.09);
#endif
#ifdef GHOST
    float meniscus = exp(-max(0.0, -d) * 0.50);
    alpha *= clamp(u_hover,0.0,1.0) * (0.12 + meniscus * 0.52);
    coat = mix(u_core, env, 0.50 + meniscus * 0.35);
#endif
    color = over(color, coat, alpha);
  }
  gl_FragColor = color;
}
`;
}
