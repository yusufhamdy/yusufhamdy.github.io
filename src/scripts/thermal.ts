const VERT = `attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }`;

const FRAG = `
precision highp float;
uniform vec2 uRes;
uniform float uTime;
uniform float uScroll;
uniform float uIntensity;
uniform vec3 uHeat[12];

const vec3 BG = vec3(0.0275);
const vec3 VIOLET = vec3(0.2471, 0.1765, 0.3529);
const vec3 MAGENTA = vec3(0.5569, 0.1882, 0.3373);
const vec3 CORAL = vec3(0.7137, 0.3804, 0.3216);
const vec3 ORANGE = vec3(0.7294, 0.4353, 0.2627);
const vec3 ICE = vec3(0.5412, 0.6039, 0.6275);
const vec3 CORE = vec3(0.7843, 0.7020, 0.7020);

float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p){
  float v = 0.0, a = 0.5;
  for (int i = 0; i < OCTAVES; i++) { v += a * noise(p); p = p * 2.02 + 7.3; a *= 0.5; }
  return v;
}
vec3 ramp(float v){
  v = clamp(v, 0.0, 1.0);
  vec3 c = mix(BG, VIOLET, smoothstep(0.08, 0.30, v));
  c = mix(c, MAGENTA, smoothstep(0.28, 0.48, v));
  c = mix(c, CORAL, smoothstep(0.46, 0.64, v));
  c = mix(c, ORANGE, smoothstep(0.60, 0.78, v));
  return mix(c, CORE, smoothstep(0.80, 1.0, v));
}

void main(){
  vec2 uv = gl_FragCoord.xy / uRes;
  float aspect = uRes.x / uRes.y;
  vec2 p = uv * vec2(aspect, 1.0) * 1.5;
  p.y += uScroll * 1.4;
  float t = uTime;

  vec2 q = vec2(fbm(p + t * 0.05), fbm(p + vec2(5.2, 1.3) - t * 0.04));
  vec2 r = vec2(fbm(p + 3.0 * q + vec2(1.7, 9.2) + t * 0.06), fbm(p + 3.0 * q + vec2(8.3, 2.8) - t * 0.05));
  float f = fbm(p + 3.0 * r);

  float v = pow(clamp((f - 0.28) * 1.35, 0.0, 1.0), 1.7);
  float bands = 6.0;
  float stepped = floor(v * bands) / bands + smoothstep(0.3, 0.7, fract(v * bands)) / bands;
  v = mix(v, stepped, 0.45);

  float cool = uScroll;
  v += (1.0 - cool) * 0.05 * smoothstep(0.1, 0.5, v);
  v *= uIntensity;

  float heat = 0.0;
  for (int i = 0; i < 12; i++) {
    vec2 d = (uv - uHeat[i].xy) * vec2(aspect, 1.0);
    heat += uHeat[i].z * exp(-dot(d, d) * 16.0);
  }
  v += heat * 0.5;

  vec3 col = ramp(v - 0.14 * cool);
  float mid = smoothstep(0.22, 0.42, v) * (1.0 - smoothstep(0.42, 0.7, v));
  col = mix(col, ICE * 0.8, mid * cool * 0.55);

  col = pow(col, vec3(0.92));
  gl_FragColor = vec4(col, 1.0);
}`;

const HEAT_POINTS = 12;
const COOL_MS = 1500;

function compile(gl: WebGLRenderingContext, type: number, src: string) {
  const shader = gl.createShader(type)!;
  gl.shaderSource(shader, src);
  gl.compileShader(shader);
  return gl.getShaderParameter(shader, gl.COMPILE_STATUS) ? shader : null;
}

function isLowEnd() {
  const nav = navigator as Navigator & { deviceMemory?: number };
  return (nav.hardwareConcurrency ?? 8) <= 4 || (nav.deviceMemory ?? 8) <= 4;
}

export function initThermal(canvas: HTMLCanvasElement) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const lowEnd = isLowEnd();
  const gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power', preserveDrawingBuffer: true });
  if (!gl) return false;

  const header = `#define OCTAVES ${lowEnd ? 3 : 5}\n`;
  const vs = compile(gl, gl.VERTEX_SHADER, VERT);
  const fs = compile(gl, gl.FRAGMENT_SHADER, header + FRAG);
  if (!vs || !fs) return false;
  const program = gl.createProgram()!;
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return false;
  gl.useProgram(program);

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(program, 'p');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

  const u = (name: string) => gl.getUniformLocation(program, name);
  const uRes = u('uRes'), uTime = u('uTime'), uScroll = u('uScroll'), uIntensity = u('uIntensity'), uHeat = u('uHeat');

  const scale = lowEnd ? 0.35 : 0.5;
  const frameMs = lowEnd ? 1000 / 30 : 1000 / 60;
  const heatPoints: { x: number; y: number; t: number }[] = [];
  const heatData = new Float32Array(HEAT_POINTS * 3);
  let scrollNorm = 0;
  let last = 0;
  let raf = 0;
  let lastPointAt = 0;

  const resize = () => {
    canvas.width = Math.max(2, Math.round(innerWidth * scale));
    canvas.height = Math.max(2, Math.round(innerHeight * scale));
    gl.viewport(0, 0, canvas.width, canvas.height);
  };

  const readScroll = () => {
    const max = document.documentElement.scrollHeight - innerHeight;
    scrollNorm = max > 0 ? Math.min(1, Math.max(0, scrollY / max)) : 0;
  };

  const draw = (now: number) => {
    heatData.fill(0);
    heatPoints.forEach((pt, i) => {
      const age = Math.min(1, (now - pt.t) / COOL_MS);
      const heat = (1 - age) * (1 - age);
      heatData.set([pt.x, pt.y, heat], i * 3);
    });
    gl.uniform2f(uRes, canvas.width, canvas.height);
    gl.uniform1f(uTime, reduced ? 14 : now / 1000);
    gl.uniform1f(uScroll, scrollNorm);
    gl.uniform1f(uIntensity, lowEnd ? 0.85 : 1);
    gl.uniform3fv(uHeat, heatData);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  const loop = (now: number) => {
    raf = requestAnimationFrame(loop);
    if (now - last < frameMs) return;
    last = now;
    while (heatPoints.length && now - heatPoints[0].t > COOL_MS) heatPoints.shift();
    draw(now);
  };

  const start = () => { if (!raf) raf = requestAnimationFrame(loop); };
  const stop = () => { cancelAnimationFrame(raf); raf = 0; };

  const onPointer = (e: PointerEvent) => {
    const now = performance.now();
    if (now - lastPointAt < 35) return;
    lastPointAt = now;
    heatPoints.push({ x: e.clientX / innerWidth, y: 1 - e.clientY / innerHeight, t: now });
    if (heatPoints.length > HEAT_POINTS) heatPoints.shift();
  };

  resize();
  readScroll();
  draw(performance.now());

  addEventListener('resize', () => { resize(); readScroll(); draw(performance.now()); });
  addEventListener('scroll', readScroll, { passive: true });
  if (reduced) {
    addEventListener('scroll', () => draw(performance.now()), { passive: true });
    return true;
  }
  addEventListener('pointermove', onPointer, { passive: true });
  addEventListener('pointerdown', onPointer, { passive: true });
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
  start();
  return true;
}
