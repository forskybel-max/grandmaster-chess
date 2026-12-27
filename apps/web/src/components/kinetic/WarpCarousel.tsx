import * as React from 'react';

export type WarpCardDetail = 'slider' | 'ring' | 'wave' | 'cross' | 'none';

export interface WarpCard {
  title: string;
  value: string;
  unit?: string;
  footer?: string;
  mesh?: string[];
  numeral?: [string, string];
  glow?: string;
  detail?: WarpCardDetail;
  accent?: string;
  labels?: string[];
}

export interface WarpCarouselProps {
  cards: WarpCard[];
  index?: number;
  defaultIndex?: number;
  onIndexChange?: (index: number) => void;
  onCenterClick?: (index: number) => void;
  autoplay?: boolean;
  interval?: number;
  step?: number;
  background?: string;
  warp?: number;
  className?: string;
  style?: React.CSSProperties;
}

const DEFAULT_FONT =
  '"Onest", -apple-system, BlinkMacSystemFont, "SF Pro Display", system-ui, sans-serif';

// Authentic 21st.dev/@louisstudios/warp-carousel WebGL2 lens geometry
const CW = 256;
const CH = 320;
const CR = 14;
const FOCAL = 734.103;
const G = {
  qA: 0.46401,
  XLA: 165.774,
  zA: 35.354,
  psiA: 1.44638,
  a1: 1.31454,
  a2: 1.10948,
  qB: 0.74999,
  XB: 204.525,
  ZB: 355.405,
  bB: 0.69311,
  bE: 0.04614,
  vC: 203.134,
  aC: 229.26,
  kB: 0.01087,
  bP: 0.99129,
  qPR: 1.01828,
  bPL: 1.0092,
  qPL: 1.07139,
};

type Pose = [number, number, number];

function poseAt(q0: number): Pose {
  let q = q0;
  if (Math.abs(q) < 1) q -= G.kB * Math.sin(Math.PI * q) ** 2;
  const s = q < 0 ? -1 : 1;
  const a = Math.abs(q);
  const half = CW / 2;
  if (a <= G.qA) {
    const t = a / G.qA;
    const xl = -half + (G.XLA + half) * Math.pow(t, G.a1);
    const zl = G.zA * t ** 4;
    const psi = G.psiA * Math.pow(t, G.a2);
    return [s * (xl + half * Math.cos(psi)), zl + half * Math.sin(psi), s * psi];
  }
  const dXL = ((G.XLA + half) * G.a1) / G.qA;
  const dZL = (G.zA * 4) / G.qA;
  const dps = (G.psiA * G.a2) / G.qA;
  let Hx: number;
  let Hz: number;
  if (a <= G.qB) {
    const L = G.qB - G.qA;
    const t = (a - G.qA) / L;
    const hx = G.XLA + CW * Math.cos(G.psiA);
    const hz = G.zA + CW * Math.sin(G.psiA);
    const dhx = dXL - CW * Math.sin(G.psiA) * dps;
    const dhz = dZL + CW * Math.cos(G.psiA) * dps;
    const h00 = 2 * t ** 3 - 3 * t ** 2 + 1;
    const h10 = t ** 3 - 2 * t ** 2 + t;
    const h01 = -2 * t ** 3 + 3 * t ** 2;
    const h11 = t ** 3 - t ** 2;
    Hx = h00 * hx + h10 * L * dhx * G.bB + h01 * G.XB + h11 * L * G.vC * G.bE;
    Hz = h00 * hz + h10 * L * dhz * G.bB + h01 * G.ZB;
  } else {
    const d = a - G.qB;
    Hx = G.XB + G.vC * d + G.aC * d * d;
    Hz = G.ZB;
  }
  const qP = s < 0 ? G.qPL : G.qPR;
  const bP = s < 0 ? G.bPL : G.bP;
  const LP = qP - G.qA;
  const tp = Math.min(1, (a - G.qA) / LP);
  const psi =
    (2 * tp ** 3 - 3 * tp ** 2 + 1) * G.psiA +
    (tp ** 3 - 2 * tp ** 2 + tp) * LP * dps * bP +
    (-2 * tp ** 3 + 3 * tp ** 2) * Math.PI;
  return [s * (Hx - half * Math.cos(psi)), Hz - half * Math.sin(psi), s * psi];
}

const TK = [0, 3, 6, 8, 10, 11, 12, 13, 14, 16, 18, 21, 25, 30, 36, 45, 55, 70, 88, 110];
const TB = [
  0, 0.02175, 0.12069, 0.22549, 0.35493, 0.43254, 0.51436, 0.5952, 0.6751, 0.83199, 0.9709,
  1.12669, 1.27958, 1.40975, 1.53561, 1.68385, 1.79183, 1.89191, 1.95233, 2,
];
const DRIFT = 0.06511;
const STEP_FRAMES = 68;

const SLOPES = (() => {
  const n = TK.length;
  const h = TK.slice(1).map((x, i) => x - TK[i]);
  const dl = h.map((hi, i) => (TB[i + 1] - TB[i]) / hi);
  const d = new Array(n).fill(0);
  for (let k = 1; k < n - 1; k++) {
    if (dl[k - 1] * dl[k] <= 0) d[k] = 0;
    else {
      const w1 = 2 * h[k] + h[k - 1];
      const w2 = h[k] + 2 * h[k - 1];
      d[k] = (w1 + w2) / (w1 / dl[k - 1] + w2 / dl[k]);
    }
  }
  const v = (dl[0] + dl[n - 2]) / 2;
  d[0] = v;
  d[n - 1] = v;
  return d;
})();

function spin(frames: number): number {
  if (frames <= 0) return 0;
  if (frames >= 110) return 1;
  let i = 0;
  while (i < TK.length - 2 && frames > TK[i + 1]) i++;
  const h = TK[i + 1] - TK[i];
  const t = (frames - TK[i]) / h;
  const h00 = 2 * t ** 3 - 3 * t ** 2 + 1;
  const h10 = t ** 3 - 2 * t ** 2 + t;
  const h01 = -2 * t ** 3 + 3 * t ** 2;
  const h11 = t ** 3 - t ** 2;
  return (h00 * TB[i] + h10 * h * SLOPES[i] + h01 * TB[i + 1] + h11 * h * SLOPES[i + 1]) / 2;
}

function parseColor(c: string, fallback: [number, number, number] = [0, 0, 0]): [number, number, number] {
  const s = (c || '').trim();
  const m = /^#([0-9a-f]{3,8})$/i.exec(s);
  if (m) {
    let h = m[1];
    if (h.length <= 4) h = h.split('').map((x) => x + x).join('');
    const n = parseInt(h.slice(0, 6), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  return fallback;
}

function rgba(c: [number, number, number], a: number) {
  return `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${a})`;
}

function bspline(t: number, out: number[]) {
  const it = 1 - t;
  out[0] = (it * it * it) / 6;
  out[1] = (3 * t * t * t - 6 * t * t + 4) / 6;
  out[2] = (-3 * t * t * t + 3 * t * t + 3 * t + 1) / 6;
  out[3] = (t * t * t) / 6;
}

function meshGrid(mesh: string[] | undefined): [number, number, number][] {
  const fallback = ['#003594', '#0056e8', '#167bff', '#021831'];
  const src = mesh && mesh.length ? mesh : fallback;
  const cols = src.map((c) => parseColor(c));
  const out: [number, number, number][] = [];
  for (let j = 0; j < 7; j++)
    for (let i = 0; i < 6; i++) {
      if (cols.length === 42) out.push(cols[j * 6 + i]);
      else {
        const k = Math.min(cols.length - 1, Math.round(((j * 6 + i) / 41) * (cols.length - 1)));
        out.push(cols[k]);
      }
    }
  return out;
}

function paintMesh(ctx: CanvasRenderingContext2D, w: number, h: number, mesh: string[] | undefined) {
  // Render smooth B-spline mesh at compact 48x60 offscreen resolution (200x faster on mobile CPU!)
  // then upscale with hardware bilinear smoothing — visually indistinguishable & zero startup freeze.
  const mw = 48;
  const mh = 60;
  const off = document.createElement('canvas');
  off.width = mw;
  off.height = mh;
  const octx = off.getContext('2d');
  if (!octx) return;

  const grid = meshGrid(mesh);
  const img = octx.createImageData(mw, mh);
  const d = img.data;
  const wx = new Float32Array(mw * 4);
  const ix = new Int32Array(mw * 4);
  const tmp = [0, 0, 0, 0];
  for (let x = 0; x < mw; x++) {
    const u = ((x + 0.5) / mw) * 5;
    const i = Math.floor(u);
    bspline(u - i, tmp);
    for (let k = 0; k < 4; k++) {
      wx[x * 4 + k] = tmp[k];
      ix[x * 4 + k] = Math.min(5, Math.max(0, i - 1 + k));
    }
  }
  const row = new Float32Array(6 * 3);
  let seed = 1234567;
  for (let y = 0; y < mh; y++) {
    const v = ((y + 0.5) / mh) * 6;
    const j = Math.floor(v);
    bspline(v - j, tmp);
    row.fill(0);
    for (let k = 0; k < 4; k++) {
      const jj = Math.min(6, Math.max(0, j - 1 + k));
      const wy = tmp[k];
      for (let i = 0; i < 6; i++) {
        const c = grid[jj * 6 + i];
        row[i * 3] += c[0] * wy;
        row[i * 3 + 1] += c[1] * wy;
        row[i * 3 + 2] += c[2] * wy;
      }
    }
    for (let x = 0; x < mw; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      for (let k = 0; k < 4; k++) {
        const wgt = wx[x * 4 + k];
        const i3 = ix[x * 4 + k] * 3;
        r += row[i3] * wgt;
        g += row[i3 + 1] * wgt;
        b += row[i3 + 2] * wgt;
      }
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      const n = (seed / 0x7fffffff - 0.5) * 1.1;
      const o = (y * mw + x) * 4;
      d[o] = r + n;
      d[o + 1] = g + n;
      d[o + 2] = b + n;
      d[o + 3] = 255;
    }
  }
  octx.putImageData(img, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(off, 0, 0, w, h);
}

function paintCard(cv: HTMLCanvasElement, card: WarpCard, family: string) {
  const w = cv.width;
  const h = cv.height;
  const ctx = cv.getContext('2d');
  if (!ctx) return;
  const k = w / CW;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, w, h);
  paintMesh(ctx, w, h, card.mesh);
  ctx.setTransform(k, 0, 0, k, 0, 0);
  ctx.textBaseline = 'alphabetic';
  const white: [number, number, number] = [255, 255, 255];
  const accent = parseColor(card.accent || '#ffffff');

  // Top-left editorial title (larger, crisp hierarchy)
  ctx.font = `600 17px ${family}`;
  ctx.fillStyle = rgba(white, 0.96);
  const lines = (card.title || '').split('\n');
  lines.slice(0, 2).forEach((ln, i) => ctx.fillText(ln, 18, 36 + i * 21));

  // Bottom-left footer
  if (card.footer) {
    ctx.font = `500 13.5px ${family}`;
    ctx.fillStyle = rgba(white, 0.9);
    ctx.fillText(card.footer, 18, 294);
  }

  const detail = card.detail || 'none';
  if (detail === 'ring') {
    const cx0 = 128;
    const cy0 = 160;
    for (let i = 0; i < 120; i++) {
      const a = (i / 120) * Math.PI * 2 - Math.PI / 2;
      const seedLen = 0.5 + 0.5 * Math.sin(i * 12.9898) * Math.sin(i * 4.1414 + 1.3);
      const top = 0.5 + 0.5 * Math.cos(a + Math.PI / 2);
      const len = 4 + 4.5 * Math.abs(seedLen) + 2 * top;
      ctx.strokeStyle = rgba(accent, 0.25 + 0.5 * top * top);
      ctx.lineWidth = 1.0 + 0.7 * top;
      const r1 = 66;
      ctx.beginPath();
      ctx.moveTo(cx0 + Math.cos(a) * r1, cy0 + Math.sin(a) * r1);
      ctx.lineTo(cx0 + Math.cos(a) * (r1 + len), cy0 + Math.sin(a) * (r1 + len));
      ctx.stroke();
    }
  } else if (detail === 'slider') {
    const xa = 24;
    const xb = 232;
    const y = 204;
    const kx = 148;
    const lg = ctx.createLinearGradient(xa, 0, xb, 0);
    lg.addColorStop(0, rgba(accent, 0.18));
    lg.addColorStop(0.6, rgba(accent, 0.9));
    lg.addColorStop(1, rgba(accent, 0.35));
    ctx.fillStyle = lg;
    ctx.fillRect(xa, y - 0.8, xb - xa, 1.6);
    ctx.save();
    ctx.shadowColor = rgba(accent, 0.95);
    ctx.shadowBlur = 9 * k;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(kx, y, 4.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    const lab = card.labels || [];
    ctx.font = `600 11.5px ${family}`;
    ctx.fillStyle = rgba(white, 0.78);
    if (lab[0]) ctx.fillText(lab[0], 24, 224);
    if (lab[1]) {
      ctx.textAlign = 'right';
      ctx.fillText(lab[1], 232, 224);
      ctx.textAlign = 'left';
    }
  } else if (detail === 'wave') {
    for (let i = 0; i < 50; i++) {
      const x = 36 + i * 3.7;
      const r1 = Math.abs(Math.sin(i * 1.65 + 0.5) * Math.cos(i * 0.52));
      const hh = 2 + 7 * r1;
      const mark = i === 24;
      ctx.fillStyle = mark ? rgba(accent, 0.95) : rgba(white, 0.32);
      ctx.fillRect(x, 212 - (mark ? 9 : hh), mark ? 1.6 : 1, mark ? 18 : hh * 2);
    }
  } else if (detail === 'cross') {
    ctx.fillStyle = rgba(white, 0.22);
    ctx.fillRect(128, 72, 0.8, 174);
    ctx.fillRect(24, 158, 208, 0.8);
  }

  // Hero central value
  const value = card.value || '';
  const fontSize = value.length >= 4 ? 62 : 76;
  ctx.font = `700 ${fontSize}px ${family}`;
  const vw = ctx.measureText(value).width;
  const x0 = 128 - vw / 2;
  const n0 = parseColor((card.numeral && card.numeral[0]) || '#ffffff');
  const n1 = parseColor((card.numeral && card.numeral[1]) || '#ffffff');
  const grad = ctx.createLinearGradient(x0, 0, x0 + vw, 0);
  grad.addColorStop(0, rgba(n0, 1));
  grad.addColorStop(1, rgba(n1, 1));

  ctx.save();
  ctx.shadowColor = rgba(n1, 0.3);
  ctx.shadowBlur = 10 * k;
  ctx.fillStyle = grad;
  ctx.fillText(value, x0, 186);
  if (card.unit) {
    ctx.font = `500 18px ${family}`;
    ctx.fillStyle = rgba(n1, 0.95);
    ctx.fillText(card.unit, x0 + vw + 4, 146);
  }
  ctx.restore();
}

function glowShape(pose: Pose): [number, number, number] {
  const [px, pz, ps] = pose;
  const c = Math.cos(ps);
  const sn = Math.sin(ps);
  if (c <= 0.02) return [0, 1, 0];
  const A = px;
  const B = FOCAL + pz;
  const tNear = B - 0.5 * CW * Math.abs(sn);
  let m = 0;
  let mx = 0;
  let mxx = 0;
  for (let u = -360; u <= 360; u += 4) {
    const h = Math.exp(-((Math.abs(u - 9) / 138) ** 4));
    if (h < 0.003) continue;
    const k = u / 1.8 / FOCAL;
    const den = sn * k - c;
    if (Math.abs(den) < 1e-4) continue;
    const s = (A - B * k) / den;
    const t = B + s * sn;
    if (t < 4) continue;
    if ((u / 1.8 / FOCAL) * t * sn - t * c >= 0) continue;
    const dsdk = (B * c - A * sn) / (den * den);
    const soft = Math.min(Math.abs(dsdk / FOCAL) * 2.2, 40) + 0.5;
    const cov = Math.max(0, Math.min(1, (CW * 0.5 - Math.abs(s)) / soft + 0.5));
    if (cov <= 0) continue;
    const near = Math.min(1, FOCAL / t);
    const rel = Math.exp(-((Math.max(t - tNear, 0) / 36) ** 1.5));
    const w = cov * near * near * rel * c * h;
    m += w;
    mx += w * u;
    mxx += w * u * u;
  }
  if (m < 0.5) return [0, 1, 0];
  const mu = mx / m;
  const sd = Math.sqrt(Math.max(1, mxx / m - mu * mu));
  const r = Math.max(6, sd / 0.581);
  return [mu, r, (m * 4) / (1.813 * r)];
}

const VERT = `#version 300 es
in vec2 aPos;
void main(){ gl_Position = vec4(aPos, 0.0, 1.0); }`;

const FRAG = `#version 300 es
precision highp float;
precision highp sampler2DArray;
uniform sampler2DArray uTex;
uniform vec2 uRes;
uniform float uUnit;
uniform vec4 uPose[8];
uniform vec3 uGlowCol[8];
uniform vec3 uGlowShape[8];
uniform vec3 uBg;
uniform float uWarp;
uniform float uMix;
out vec4 outColor;

const float F = ${FOCAL.toFixed(2)};
const float CW = ${CW.toFixed(1)};
const float CH = ${CH.toFixed(1)};
const float CR = ${CR.toFixed(1)};

float lensH(float a){
  if (a <= 232.0) return a;
  float k[9] = float[9](232.0, 238.0, 245.0, 253.0, 262.0, 275.0, 295.0, 325.0, 360.0);
  float d[9] = float[9](1.1759, 1.0671, 1.0156, 1.0965, 0.6487, 0.2700, -0.1991, -0.4782, -0.0318);
  float s = 232.0;
  for (int i = 0; i < 8; i++){
    if (a <= k[i]) break;
    float x = min(a, k[i+1]);
    float t = (x - k[i]) / (k[i+1] - k[i]);
    s += (x - k[i]) * mix(1.0, mix(d[i], d[i+1], t * 0.5), uWarp);
  }
  if (a > 360.0) s += (a - 360.0) * mix(1.0, d[8], uWarp);
  return s;
}
float lensS(float a){
  float t = clamp((a - 262.0) / 93.0, 0.0, 2.0);
  return 1.0 + uWarp * (0.42 * pow(t, 1.5) + 0.045 * smoothstep(320.0, 360.0, a));
}
float sdRound(vec2 p, vec2 b, float r){
  vec2 q = abs(p) - b + r;
  return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
}
vec4 shadeCard(vec4 pose, vec2 ps, float fx, float fy, out float depth){
  depth = 1e9;
  if (pose.w < 0.0) return vec4(0.0);
  float k = ps.x / F;
  float c = cos(pose.z), sn = sin(pose.z);
  float den = sn * k - c;
  if (abs(den) < 1e-5) return vec4(0.0);
  float A = pose.x, B = F + pose.y;
  float s = (A - B * k) / den;
  float t = B + s * sn;
  if (t < 4.0) return vec4(0.0);
  float y = t * ps.y / F;
  float dsdk = (B * c - A * sn) / (den * den);
  float fs = min(abs(dsdk / F) * fx, 48.0);
  float fyc = min(t / F * fy, 48.0);
  vec2 p = vec2(s, y);
  float d = sdRound(p, vec2(CW, CH) * 0.5, CR);
  vec2 q = abs(p) - vec2(CW, CH) * 0.5 + CR;
  vec2 n = q.x > q.y ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
  if (q.x > 0.0 && q.y > 0.0) n = normalize(q);
  float fp = length(vec2(fs * n.x, fyc * n.y)) + 1e-4;
  if (d > fp) return vec4(0.0);
  float cov = clamp(0.5 - d / fp, 0.0, 1.0);
  if (cov <= 0.0) return vec4(0.0);
  vec2 uv = vec2(s / CW + 0.5, 0.5 - y / CH);
  vec4 tex = textureGrad(uTex, vec3(uv, pose.w), vec2(fs / CW, 0.0), vec2(0.0, fyc / CH));
  depth = t;
  return vec4(tex.rgb, 1.0) * cov;
}
vec4 scene(vec2 ps, float fx, float fy, int base){
  vec4 col[4];
  float dep[4];
  for (int i = 0; i < 4; i++) col[i] = shadeCard(uPose[base + i], ps, fx, fy, dep[i]);
  for (int i = 0; i < 3; i++)
    for (int j = 0; j < 3; j++)
      if (j < 3 - i && dep[j] > dep[j+1]) {
        float td = dep[j]; dep[j] = dep[j+1]; dep[j+1] = td;
        vec4 tc = col[j]; col[j] = col[j+1]; col[j+1] = tc;
      }
  vec4 acc = vec4(0.0);
  for (int i = 0; i < 4; i++) acc += (1.0 - acc.a) * col[i];
  return acc;
}
vec4 glowAt(vec2 pu, float halfH, int base){
  vec4 sum = vec4(0.0);
  float gH = min(halfH, 235.0);
  float dy = min(abs((gH - 10.0) - pu.y), abs(pu.y + (gH - 10.0)));
  if (dy > 38.0) return sum;
  for (int i = 0; i < 4; i++){
    vec3 sh = uGlowShape[base + i];
    if (sh.z <= 0.0) continue;
    float E = exp(-pow(abs(pu.x - sh.x) / sh.y, 4.0));
    if (E < 0.002) continue;
    float v = exp(-pow(dy / (18.0 * (0.45 + 0.55 * sqrt(E))), 3.0));
    float w = sh.z * E * v * 0.16;
    sum += vec4(uGlowCol[base + i] * w, w);
  }
  return sum;
}
vec3 stage(vec2 pu, float halfH, int base){
  vec4 g = glowAt(pu, halfH, base);
  if (g.a <= 0.0) return uBg;
  float I = clamp(g.a, 0.0, 1.0);
  vec3 drop = uBg - g.rgb / g.a;
  return uBg - drop * pow(vec3(I), vec3(0.85, 1.4, 1.0));
}
vec3 render(vec2 pu, float halfH, int base){
  float au = min(abs(pu.x), 360.0);
  float px = 1.0 / uUnit;
  vec3 bg = stage(pu, halfH, base);
  if (au < 236.0 || uWarp <= 0.0) {
    vec4 c = scene(pu, px, px, base);
    return c.rgb + (1.0 - c.a) * bg;
  }
  float e = 0.064 * uWarp * smoothstep(275.0, 360.0, au);
  float S0 = lensS(au);
  float sg = pu.x < 0.0 ? -1.0 : 1.0;
  float blur = 1.0 + 30.0 * pow(smoothstep(240.0, 340.0, au), 1.5) * uWarp;
  float fyb = 1.0 + 15.0 * smoothstep(280.0, 352.0, au) * uWarp;
  float gain = 1.0 + 0.14 * smoothstep(285.0, 350.0, au) * uWarp;
  vec3 acc;
  for (int ch = 0; ch < 3; ch++){
    float off = uWarp * (ch == 0 ? -20.92 : (ch == 1 ? 0.0 : 11.91));
    float h = lensH(au) + off * smoothstep(289.8, 344.9, au);
    float h0 = lensH(au - 0.5) + off * smoothstep(289.8, 344.9, au - 0.5);
    float h1 = lensH(au + 0.5) + off * smoothstep(289.8, 344.9, au + 0.5);
    float fx = px * max(abs(h1 - h0), 0.02) * blur;
    float S = S0 * (ch == 0 ? 1.0 + e : (ch == 1 ? 1.0 : 1.0 - e));
    vec4 c = scene(vec2(sg * h, pu.y / S), fx, px / S * fyb, base);
    c.rgb = min(c.rgb * gain, vec3(c.a));
    acc[ch] = (c.rgb + (1.0 - c.a) * bg)[ch];
  }
  return acc;
}
void main(){
  vec2 fc = gl_FragCoord.xy;
  vec2 pu = (fc - 0.5 * uRes) / uUnit;
  float halfH = 0.5 * uRes.y / uUnit;
  vec3 col = render(pu, halfH, 0);
  if (uMix > 0.0) col = mix(col, render(pu, halfH, 4), uMix);
  outColor = vec4(col, 1.0);
}`;

interface GLState {
  gl: WebGL2RenderingContext;
  prog: WebGLProgram;
  tex: WebGLTexture;
  loc: Record<string, WebGLUniformLocation | null>;
}

function createGL(canvas: HTMLCanvasElement): GLState | null {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, premultipliedAlpha: false });
  if (!gl) return null;
  const sh = (type: number, src: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) return null;
    return s;
  };
  const vs = sh(gl.VERTEX_SHADER, VERT);
  const fs = sh(gl.FRAGMENT_SHADER, FRAG);
  if (!vs || !fs) return null;
  const prog = gl.createProgram()!;
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.bindAttribLocation(prog, 0, 'aPos');
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const tex = gl.createTexture()!;
  const loc: Record<string, WebGLUniformLocation | null> = {};
  for (const n of ['uTex', 'uRes', 'uUnit', 'uPose', 'uGlowCol', 'uGlowShape', 'uBg', 'uWarp', 'uMix']) {
    loc[n] = gl.getUniformLocation(prog, n);
  }
  return { gl, prog, tex, loc };
}

function uploadCards(st: GLState, canvases: HTMLCanvasElement[]) {
  const { gl, tex } = st;
  const w = canvases[0].width;
  const h = canvases[0].height;
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex);
  gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.RGBA8, w, h, canvases.length, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  canvases.forEach((cv, i) => {
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, w, h, 1, gl.RGBA, gl.UNSIGNED_BYTE, cv);
  });
  gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
}

const mod = (a: number, n: number) => ((a % n) + n) % n;

export function WarpCarousel({
  cards,
  index,
  defaultIndex = 0,
  onIndexChange,
  onCenterClick,
  autoplay = false,
  interval = 5,
  step = 1,
  background = '#F5F5F7',
  warp = 1,
  className = '',
  style,
}: WarpCarouselProps) {
  const wrapRef = React.useRef<HTMLDivElement>(null);
  const canvasRef = React.useRef<HTMLCanvasElement>(null);

  const list = React.useMemo(() => {
    const out: WarpCard[] = [];
    while (out.length < 4) out.push(...cards);
    return out;
  }, [cards]);

  const realCount = cards.length;
  const N = list.length;
  const controlled = index !== undefined;
  const [inner, setInner] = React.useState(defaultIndex);
  const current = controlled ? (index as number) : inner;

  const live = React.useRef({
    P: current,
    from: current,
    to: current,
    t0: 0,
    v: 0,
    mode: 'rest' as 'rest' | 'spin' | 'drag' | 'spring',
    dragX: 0,
    dragP: 0,
    downX: 0,
    moved: false,
    lastT: 0,
    nextAuto: Infinity,
  });

  const propsRef = React.useRef({ onIndexChange, onCenterClick, controlled, autoplay, interval, step, realCount });
  propsRef.current = { onIndexChange, onCenterClick, controlled, autoplay, interval, step, realCount };
  const handles = React.useRef({ kick: () => {}, draw: () => {} });
  const lastIndex = React.useRef(current);

  const request = React.useCallback((next: number) => {
    const p = propsRef.current;
    if (p.onIndexChange) p.onIndexChange(mod(next, p.realCount));
    if (!p.controlled) setInner(next);
  }, []);

  React.useEffect(() => {
    const L = live.current;
    const prev = lastIndex.current;
    lastIndex.current = current;
    if (prev === current) return;
    let delta = current - prev;
    if (propsRef.current.controlled && Math.abs(delta) > realCount / 2) {
      delta -= Math.sign(delta) * realCount;
    }
    const now = performance.now() / 1000;
    if (L.mode !== 'spring') {
      const base = Math.round(L.P - DRIFT) + delta;
      L.from = L.P;
      L.to = base;
      L.t0 = now;
      L.mode = 'spin';
    }
    handles.current.kick();
  }, [current, realCount]);

  React.useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;

    const gls = createGL(canvas);
    const ctx2d = gls ? null : canvas.getContext('2d');
    let cardCanvases: HTMLCanvasElement[] = [];
    let texW = 0;
    let raf = 0;
    let disposed = false;

    const bg = parseColor(background, [245, 245, 247]);
    const glowCols = list.map((c) => parseColor(c.glow || '#0066ff'));

    const paintAll = (w: number) => {
      cardCanvases = list.map((card) => {
        const cv = document.createElement('canvas');
        cv.width = w;
        cv.height = Math.round((w * CH) / CW);
        paintCard(cv, card, DEFAULT_FONT);
        return cv;
      });
      texW = w;
      if (gls) uploadCards(gls, cardCanvases);
    };

    let W = 0;
    let H = 0;
    let unit = 1;
    const resize = () => {
      const r = wrap.getBoundingClientRect();
      const isCoarse = window.matchMedia?.('(pointer: coarse)').matches;
      const dpr = Math.min(window.devicePixelRatio || 1, isCoarse ? 1.25 : 1.5);
      W = Math.max(2, Math.round(r.width * dpr));
      H = Math.max(2, Math.round(r.height * dpr));
      if (canvas.width !== W) canvas.width = W;
      if (canvas.height !== H) canvas.height = H;
      unit = Math.min(W / 445, H / 362);
      const want = Math.min(640, Math.max(360, Math.round(CW * unit * 1.25)));
      if (texW === 0 || Math.abs(want - texW) > 64) paintAll(want);
    };

    const poseSet = (P: number) => {
      const ids = Array.from({ length: N }, (_, c) => ({ c, q: mod(c - P + N / 2, N) - N / 2 }))
        .sort((a, b) => Math.abs(a.q) - Math.abs(b.q))
        .slice(0, 4);
      return ids.map(({ c, q }) =>
        Math.abs(q) > 2.05 ? { pose: [0, 0, 0] as Pose, layer: -1 } : { pose: poseAt(q), layer: c }
      );
    };

    const poseArr = new Float32Array(32);
    const glowArr = new Float32Array(24);
    const shapeArr = new Float32Array(24);
    const L = live.current;

    const draw = (now: number) => {
      if (disposed) return;
      if (L.mode === 'spin') {
        const f = ((now - L.t0) * 30 * 110) / STEP_FRAMES;
        L.P = L.from + (L.to - L.from) * spin(f);
        if (f >= 110) {
          L.P = L.to;
          L.mode = 'rest';
        }
      } else if (L.mode === 'spring') {
        const dt = Math.min(0.034, Math.max(0, now - L.lastT));
        L.lastT = now;
        for (let i = 0; i < 4; i++) {
          const acc = -72 * (L.P - L.to) - 14.5 * L.v;
          L.v += (acc * dt) / 4;
          L.P += (L.v * dt) / 4;
        }
        if (Math.abs(L.P - L.to) < 5e-4 && Math.abs(L.v) < 4e-3) {
          L.P = L.to;
          L.v = 0;
          L.mode = 'rest';
        }
      }

      const setA = poseSet(L.P);
      if (gls) {
        const { gl, prog, loc } = gls;
        gl.viewport(0, 0, W, H);
        gl.useProgram(prog);
        setA.forEach((s, i) => {
          poseArr[i * 4] = s.pose[0];
          poseArr[i * 4 + 1] = s.pose[1];
          poseArr[i * 4 + 2] = s.pose[2];
          poseArr[i * 4 + 3] = s.layer;
          const gc = s.layer >= 0 ? glowCols[s.layer] : [245, 245, 247];
          glowArr[i * 3] = gc[0] / 255;
          glowArr[i * 3 + 1] = gc[1] / 255;
          glowArr[i * 3 + 2] = gc[2] / 255;
          const gs = s.layer >= 0 ? glowShape(s.pose) : [0, 1, 0];
          shapeArr[i * 3] = gs[0];
          shapeArr[i * 3 + 1] = gs[1];
          shapeArr[i * 3 + 2] = gs[2];
        });
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D_ARRAY, gls.tex);
        gl.uniform1i(loc.uTex, 0);
        gl.uniform2f(loc.uRes, W, H);
        gl.uniform1f(loc.uUnit, unit);
        gl.uniform4fv(loc.uPose, poseArr);
        gl.uniform3fv(loc.uGlowCol, glowArr);
        gl.uniform3fv(loc.uGlowShape, shapeArr);
        gl.uniform3f(loc.uBg, bg[0] / 255, bg[1] / 255, bg[2] / 255);
        gl.uniform1f(loc.uWarp, Math.max(0, Math.min(1, warp)));
        gl.uniform1f(loc.uMix, 0);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      } else if (ctx2d && cardCanvases[mod(current, N)]) {
        ctx2d.fillStyle = background;
        ctx2d.fillRect(0, 0, W, H);
        const cv = cardCanvases[mod(current, N)];
        const cw = CW * unit;
        const ch = CH * unit;
        ctx2d.drawImage(cv, (W - cw) / 2, (H - ch) / 2, cw, ch);
      }
    };

    const loop = () => {
      raf = 0;
      if (disposed) return;
      const now = performance.now() / 1000;
      draw(now);
      if (L.mode !== 'rest') raf = requestAnimationFrame(loop);
    };

    const kick = () => {
      if (!raf && !disposed) raf = requestAnimationFrame(loop);
    };

    handles.current = { kick, draw: () => draw(performance.now() / 1000) };

    resize();
    const ro = new ResizeObserver(() => {
      resize();
      draw(performance.now() / 1000);
    });
    ro.observe(wrap);
    draw(performance.now() / 1000);

    return () => {
      disposed = true;
      if (raf) cancelAnimationFrame(raf);
      ro.disconnect();
      if (gls) {
        gls.gl.deleteTexture(gls.tex);
        gls.gl.deleteProgram(gls.prog);
      }
    };
  }, [list, background, warp, N]);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button > 0) return;
    const L = live.current;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    L.mode = 'drag';
    L.dragX = e.clientX;
    L.downX = e.clientX;
    L.dragP = L.P;
    L.v = 0;
    L.moved = false;
    L.lastT = performance.now() / 1000;
    handles.current.kick();
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const L = live.current;
    if (L.mode !== 'drag') return;
    const r = wrapRef.current!.getBoundingClientRect();
    const unitCss = Math.min(r.width / 445, r.height / 362);
    const now = performance.now() / 1000;
    const P = L.dragP - (e.clientX - L.dragX) / (unitCss * 280);
    const dt = Math.max(1 / 240, now - L.lastT);
    L.v = 0.6 * L.v + 0.4 * ((P - L.P) / dt);
    L.P = P;
    L.lastT = now;
    if (Math.abs(e.clientX - L.downX) > 6) L.moved = true;
    handles.current.kick();
  };

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const L = live.current;
    if (L.mode !== 'drag') return;
    const now = performance.now() / 1000;
    if (!L.moved) {
      L.mode = 'rest';
      const r = wrapRef.current!.getBoundingClientRect();
      const u = (e.clientX - r.left - r.width / 2) / Math.min(r.width / 445, r.height / 362);
      if (u > 145) request(lastIndex.current + 1);
      else if (u < -145) request(lastIndex.current - 1);
      else propsRef.current.onCenterClick?.(mod(lastIndex.current, realCount));
      return;
    }
    if (now - L.lastT > 0.08) L.v = 0;
    const target = Math.round(L.P + L.v * 0.16);
    const from = Math.round(L.dragP);
    L.to = target;
    L.mode = 'spring';
    L.lastT = now;
    const next = lastIndex.current + (target - from);
    if (next !== lastIndex.current) {
      lastIndex.current = next;
      const p = propsRef.current;
      if (p.onIndexChange) p.onIndexChange(mod(next, p.realCount));
      if (!p.controlled) setInner(next);
    }
    handles.current.kick();
  };

  return (
    <div className={`relative ${className}`}>
      <div
        ref={wrapRef}
        role="region"
        aria-roledescription="carousel"
        aria-label="Game modes"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        style={{
          position: 'relative',
          width: '100%',
          height: 344,
          overflow: 'hidden',
          background,
          touchAction: 'pan-y',
          userSelect: 'none',
          cursor: 'grab',
          ...style,
        }}
      >
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block' }}
        />
      </div>

      {/* Crisp Apple light pagination pills */}
      <div className="mt-1 flex items-center justify-center gap-1.5">
        {cards.map((_, idx) => {
          const active = mod(current, realCount) === idx;
          return (
            <button
              key={idx}
              type="button"
              aria-label={`Slide ${idx + 1}`}
              onClick={() => request(idx)}
              className="h-1.5 rounded-full transition-[width,background-color] duration-200"
              style={{
                width: active ? 22 : 6,
                backgroundColor: active ? '#0A0A0D' : 'rgba(10,10,13,0.18)',
              }}
            />
          );
        })}
      </div>
    </div>
  );
}
