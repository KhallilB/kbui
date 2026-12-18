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
precision highp float;
#define ${material.toUpperCase()}
varying vec2 v_uv;
uniform vec2 u_size, u_drawSize, u_hoverPos, u_contact, u_dockOffset;
uniform float u_radius, u_lift, u_hover, u_prox, u_press, u_dark, u_persist, u_dispersion;
uniform vec3 u_core;
uniform vec4 u_waves[4];

float box(vec2 p, vec2 halfBox, float r) {
  r = min(r, min(halfBox.x, halfBox.y));
  vec2 q = abs(p) - halfBox + r;
  return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
}

float smoothTanh(float x) {
  float e = exp(-2.0 * max(x, 0.0));
  return (1.0 - e) / (1.0 + e);
}

float smin(float a, float b, float k) {
  float h = max(k - abs(a - b), 0.0) / k;
  return min(a, b) - h * h * k * 0.25;
}

float faceAt(vec2 p, vec2 halfBox, float radius) {
  float distance = box(p, halfBox, radius);
#ifdef DOCK
  float len = length(u_dockOffset);
  if (len > 0.01) {
    float t = smoothstep(0.0, 6.0, len);
    vec2 shift = clamp(u_dockOffset, -halfBox, halfBox) * 0.5;
    vec2 lobe = max(halfBox - abs(shift), vec2(0.5));
    float k = 6.0 * smoothstep(0.5, 10.0, len);
    float a = box(p + shift, lobe, radius);
    float b = box(p - shift, lobe * mix(1.0, 0.92, t), radius);
    float merged = k > 0.01 ? smin(a, b, k) : min(a, b);
    distance = mix(distance, merged, t);
  }
#endif
  return distance;
}

float face(vec2 p, vec2 halfBox) {
  return faceAt(p, halfBox, u_radius);
}

vec3 studio(vec3 ray, vec3 bounceTint, float roughness) {
  float ry = ray.y + ray.x * 0.14;
  float softbox = smoothstep(-0.04, -0.50, ry) * (1.0 - smoothstep(-0.75, -0.99, ry) * 0.30);
  float keyRibbon = exp(-pow((ry + 0.42) * mix(5.2, 2.4, roughness), 2.0)) * (1.0 - roughness * 0.55);
  float horizonDip = exp(-pow((ry - 0.10) * 4.0, 2.0));
  float deskBounce = smoothstep(0.16, 0.78, ry);
  vec3 sky = mix(vec3(0.98, 0.99, 1.0), vec3(0.86, 0.91, 1.0), u_dark);
  vec3 card = mix(vec3(0.24, 0.28, 0.36), vec3(0.04, 0.06, 0.10), u_dark);
  vec3 desk = mix(bounceTint * 0.95 + vec3(0.10), bounceTint * 0.74 + vec3(0.06), u_dark);
  vec3 env = mix(vec3(0.54, 0.58, 0.64), sky, softbox);
  env = mix(env, card, horizonDip * mix(0.56, 0.82, u_dark));
  env = mix(env, desk, deskBounce * 0.76);
  env += vec3(1.0, 0.992, 0.98) * keyRibbon * mix(0.64, 0.54, u_dark);
  return env;
}

float waves(vec2 surface, float zDown) {
  float sum = 0.0;
  float decayRate = 2.1 / max(u_persist, 0.4);
  for (int i = 0; i < 4; ++i) {
    vec4 w = u_waves[i];
    if (w.w > 0.001 && w.z < u_persist * 1.45) {
      vec2 origin = (w.xy - 0.5) * u_size;
      float r3D = length(surface - origin) + zDown * 2.4;
      float phase = (r3D - w.z * 185.0) * 0.085;
      float fade = exp(-w.z * decayRate) * exp(-r3D * 0.004);
      fade *= 1.0 - smoothstep(u_persist, u_persist * 1.45, w.z);
      sum -= sin(phase * 1.85) * exp(-phase * phase * 0.55) * fade * w.w * 0.16;
    }
  }
  return sum;
}

float heightAt(vec2 p, vec2 halfBox) {
  float d = face(p, halfBox);
  float inside = max(0.0, -d);
  float bevel = min(6.8, min(u_size.x, u_size.y) * 0.36);
  float plateau = smoothTanh(inside / max(bevel, 1.0));
  vec2 normP = p / max(halfBox, vec2(1.0));
  float crown = (1.0 - dot(normP, normP) * 0.09) * 0.075 * plateau;
  vec2 contact = (u_contact - 0.5) * u_size;
  float dist = length(p - contact) / clamp(min(u_size.x, u_size.y) * 0.64, 16.0, 44.0);
  float pAmp = u_press * 0.78;
  float dent = -exp(-dist * dist * 1.95) * 0.36 * pAmp;
  float ridge = exp(-pow(dist - 1.20, 2.0) * 1.85) * 0.12 * pAmp;
  return plateau + crown + dent + ridge + waves(p, 0.0);
}

float coverage(float d) {
  return 1.0 - smoothstep(-0.55, 0.55, d);
}

vec4 over(vec4 below, vec3 color, float alpha) {
  return vec4(clamp(color, 0.0, 1.0) * alpha, alpha) + below * (1.0 - alpha);
}

void main() {
  vec2 p = vec2(v_uv.x - 0.5, 0.5 - v_uv.y) * u_drawSize;
  vec2 halfBox = max(u_size * 0.5 - 0.4, vec2(0.5));
  float deskY = 0.0;
  float roughness = 0.0;
#if defined(RAISED) || defined(DOCK)
  deskY = 1.4;
#endif
#ifdef FLUSH
  roughness = 0.42;
#endif
  vec2 tiltVec = (u_hoverPos - 0.5) * u_hover * (1.0 - u_press);
  float tiltLift = dot(clamp(p / max(halfBox, vec2(1.0)), -1.0, 1.0), tiltVec) * 1.9;
  float localLift = u_lift + tiltLift;
#if defined(RAISED) || defined(DOCK)
  localLift = max(0.4, u_lift + tiltLift);
#endif
  float topY = deskY - localLift;
  vec2 pBase = p - vec2(0.0, deskY);
  vec2 top = p - vec2(0.0, topY);
  float d = face(top, halfBox);
  float dDesk = face(pBase, halfBox);

  float isLight = smoothstep(0.62, 0.88, dot(u_core, vec3(0.299, 0.587, 0.114)));
  vec3 deepColor = mix(u_core * 0.74, u_core * 0.86, isLight);
  vec3 wallBase = mix(u_core * 0.84, u_core * 0.90, isLight);
  vec3 bounceTint = mix(mix(u_core, vec3(1.0, 0.97, 0.94), 0.32), vec3(0.86, 0.90, 0.96), isLight);
  vec3 borderColor = mix(u_core * 0.52, mix(vec3(0.68, 0.72, 0.78), vec3(0.36, 0.40, 0.48), u_dark), isLight);

  vec4 color = vec4(0.0);

#ifndef GHOST
  float shStrength = 1.0;
#ifdef FLUSH
  shStrength = localLift >= 0.0 ? clamp(0.08 + localLift / 3.0, 0.0, 0.30) : 0.0;
#endif
  if (shStrength > 0.01) {
    float shadowSpread = 1.2 + max(0.0, localLift) * 0.55;
    float contactAO = exp(-max(0.0, dDesk) * 1.45) * mix(0.09, 0.24, u_dark) * shStrength;
    float ambientD = face(pBase - vec2(0.0, 0.55 + max(0.0, localLift) * 0.16), halfBox);
    float ambientSh = exp(-max(0.0, ambientD) / shadowSpread) * mix(0.04, 0.14, u_dark) * shStrength;
    float shadowAlpha = clamp(contactAO + ambientSh, 0.0, 0.36) * (1.0 - smoothstep(3.5, 6.5, dDesk));
    vec3 shadowCol = mix(vec3(0.08, 0.12, 0.20), vec3(0.0), u_dark);
    color = over(color, shadowCol, shadowAlpha);
  }
#endif

#ifdef FLUSH
  float pocket = coverage(dDesk);
  if (pocket > 0.0) {
    float cavity = smoothstep(-halfBox.y, halfBox.y, pBase.y);
    vec3 pocketShade = mix(deepColor * (0.86 - 0.08 * u_press), mix(u_core, vec3(1.0), 0.14), cavity);
    color = over(color, pocketShade, pocket * 0.78);
  }
#endif

#ifndef GHOST
  if (localLift > 0.2) {
    float column = face(p - vec2(0.0, (topY + deskY) * 0.5), halfBox + vec2(0.0, localLift * 0.5));
    float wall = coverage(column);
    if (wall > 0.0) {
      float wallV = clamp((p.y - (topY + halfBox.y - u_radius)) / max(localLift + u_radius, 1.0), 0.0, 1.0);
      float cornerX = abs(p.x) / max(halfBox.x, 1.0);
      float cornerPillar = exp(-pow((cornerX - 0.86) * 7.5, 2.0)) * (1.0 - roughness * 0.45);
      float centerCaustic = exp(-pow((p.x / max(halfBox.x, 1.0)) * 1.4, 2.0));
      float zDown = max(0.0, d);
      vec2 shoulder = clamp(top, -halfBox, halfBox);
      float wallWaveSlope = (waves(shoulder, max(0.0, zDown - 0.8)) - waves(shoulder, zDown + 0.8)) * 6.2;
      vec3 wallColor = mix(wallBase, deepColor * 0.74, wallV * 0.55);
      wallColor += bounceTint * (centerCaustic * 0.20 + cornerPillar * 0.36) * (1.0 - wallV * 0.45);
      wallColor += mix(vec3(1.0), bounceTint, 0.35) * max(0.0, wallWaveSlope) * mix(0.52, 0.28, isLight);
      wallColor *= (1.0 - max(0.0, -wallWaveSlope) * mix(0.26, 0.14, isLight));
      float deskSeam = smoothstep(-2.0, 0.0, dDesk);
      wallColor = mix(wallColor, borderColor * 0.68, deskSeam * 0.55);
      float bottomGlow = exp(-pow((dDesk + 1.5) * 1.2, 2.0));
      wallColor += mix(vec3(1.0), bounceTint, 0.5) * bottomGlow * mix(0.22, 0.14, isLight);
      color = over(color, wallColor, wall);
    }
  }
#endif

  float alpha = coverage(d);
  if (alpha > 0.0) {
    float inside = max(0.0, -d);
    vec2 gradient = vec2(
      heightAt(top - vec2(1.0, 0.0), halfBox) - heightAt(top + vec2(1.0, 0.0), halfBox),
      heightAt(top - vec2(0.0, 1.0), halfBox) - heightAt(top + vec2(0.0, 1.0), halfBox)
    );
    vec2 hoverTilt = tiltVec * 0.58;
    vec3 normal = normalize(vec3(gradient * 3.8 + hoverTilt, 1.0));
    vec3 view = vec3(0.0, 0.0, 1.0);
    vec3 ray = reflect(-view, normal);
    vec3 rInt = refract(-view, normal, 1.0 / 1.48);
    float nDotV = clamp(dot(normal, view), 0.0, 1.0);
    float fresnel = 0.04 + 0.96 * pow(1.0 - nDotV, mix(3.3, 2.4, roughness));
    vec3 env = studio(ray, bounceTint, roughness);
    if (u_dispersion > 0.001) {
      float graze = pow(1.0 - nDotV, 2.0);
      vec3 red = studio(normalize(ray + vec3(0.045, -0.024, 0.0)), bounceTint, roughness);
      vec3 blue = studio(normalize(ray + vec3(-0.045, 0.024, 0.0)), bounceTint, roughness);
      env = mix(env, vec3(red.r, env.g, blue.b), graze * u_dispersion * mix(1.0, 0.55, isLight));
    }
#ifdef GHOST
    float lw = waves(top, 0.0);
    vec2 hoverPt = (u_hoverPos - 0.5) * u_size;
    float condense = exp(-length(top - hoverPt) / max(max(u_size.x, u_size.y) * 0.65, 24.0));
    float meniscus = smoothstep(-1.6, -0.25, d);
    vec3 filmBase = mix(vec3(0.95, 0.965, 0.99), vec3(0.22, 0.26, 0.34), u_dark);
    vec3 coat = mix(filmBase, env, clamp(fresnel * 0.85, 0.0, 0.90));
    coat += vec3(1.0) * max(0.0, lw) * 0.32;
    coat = mix(coat, borderColor, meniscus * 0.55);
    float filmAlpha = alpha * clamp(u_hover, 0.0, 1.0) * (0.20 + condense * 0.16 + 0.56 * fresnel + meniscus * 0.42 + u_press * 0.20);
    color = over(color, coat, clamp(filmAlpha, 0.0, 0.90));
#else
    float jacket = min(2.2, min(halfBox.x, halfBox.y) * 0.16);
    float coreRadius = max(1.5, u_radius - jacket * 0.85);
    vec2 pCore = top + rInt.xy * mix(5.5, 2.8, roughness);
    float dCore = faceAt(pCore, max(halfBox - jacket, vec2(0.5)), coreRadius);
    float coreBlur = 0.9 + roughness * 2.5;
    float coreMask = smoothstep(coreBlur, -coreBlur, dCore);
    float coreRim = exp(-pow(dCore * (1.1 / (1.0 + roughness)), 2.0)) * (1.0 - roughness * 0.55);
    float vGrad = clamp((top.y / max(u_size.y, 1.0)) + 0.5 + rInt.y * 0.14, 0.0, 1.0);
    float hoverLift = u_hover * (1.0 - u_press * 0.5);
    vec3 coreCol = mix(u_core, deepColor, vGrad * 0.30);
    coreCol = mix(coreCol, coreCol * 1.05 + vec3(0.015), hoverLift * (1.0 - isLight * 0.6));
    coreCol *= mix(mix(0.95, 0.98, isLight), mix(1.05, 1.02, isLight), clamp(0.5 - normal.y * 0.5, 0.0, 1.0));
    vec3 jacketCol = mix(deepColor * 0.88, u_core * 0.96, 0.45);
    if (isLight > 0.5) {
      jacketCol = mix(u_core * 0.94, vec3(0.98, 0.985, 0.995), clamp(0.5 - normal.y * 0.5, 0.0, 1.0) * 0.5);
    }
    float rimEnergy = max(u_hover, u_prox * 0.55);
    vec2 hoverPt = (u_hoverPos - 0.5) * u_size;
    float rimGlowDir = mix(1.0, 0.65 + 0.35 * clamp(dot(normalize(top + vec2(0.001)), normalize(hoverPt + vec2(0.001))), -1.0, 1.0), u_hover);
    vec3 body = mix(jacketCol, coreCol, coreMask);
    body += mix(bounceTint, vec3(1.0), 0.45) * coreRim * mix(0.12, 0.08, isLight) * (0.65 + 0.45 * rimEnergy);
    float coatStrength = mix(0.74, 0.48, isLight) * (1.0 - roughness * 0.32);
    vec3 coat = mix(body, env, clamp(fresnel * coatStrength, 0.0, 0.82));
#ifdef FLUSH
    if (localLift < 0.0) {
      float insetShadow = smoothstep(-4.5, -0.3, d) * smoothstep(0.0, 0.85, -normal.y) * clamp(-localLift, 0.0, 1.2);
      coat *= (1.0 - insetShadow * mix(0.16, 0.32, u_dark));
    }
#endif
    float rimBand = (1.0 - coreMask) * smoothstep(-0.2, -1.8, d);
    vec3 causticCol = mix(vec3(1.0, 0.99, 0.97), bounceTint, 0.45);
    coat += causticCol * rimBand * rimEnergy * rimGlowDir * mix(0.14, 0.09, isLight);
    coat += causticCol * coreRim * u_hover * rimGlowDir * mix(0.10, 0.06, isLight);
    float localWave = waves(top, 0.0);
    float waveShimmer = max(0.0, localWave) * 1.85;
    coat += mix(bounceTint, vec3(1.0), 0.35) * waveShimmer * mix(0.38, 0.16, isLight) * (1.0 - roughness * 0.35);
    coat *= (1.0 - max(0.0, -localWave) * 0.85 * mix(0.20, 0.11, isLight));
    float shoulderRim = smoothstep(-1.15, -0.15, d);
    float lowerLip = smoothstep(-1.6, -0.35, d) * smoothstep(0.0, 0.8, normal.y);
#ifdef FLUSH
    vec3 flushEdge = mix(
      mix(u_core * 0.62, vec3(0.46, 0.51, 0.58), isLight),
      mix(u_core + vec3(0.24), vec3(0.58, 0.63, 0.72), 0.40),
      u_dark
    );
    coat = mix(coat, flushEdge, shoulderRim * mix(0.52, 0.62, isLight));
#else
    vec3 glassEdge = mix(borderColor, mix(u_core, vec3(1.0), 0.25), 0.30);
    coat = mix(coat, glassEdge, shoulderRim * mix(0.18, 0.32, isLight));
#endif
    coat += mix(vec3(1.0), bounceTint, 0.45) * lowerLip * mix(0.20, 0.12, isLight) * (1.0 - roughness * 0.5);
    color = over(color, coat, alpha);
#endif
  }
  gl_FragColor = color;
}
`;
}
