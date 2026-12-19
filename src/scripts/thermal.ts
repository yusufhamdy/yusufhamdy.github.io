const VERT = `attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }`;

const FRAG = `
precision highp float;
uniform vec2 uRes;
uniform float uTime;
uniform float uRot;
uniform float uSteps;
uniform float uAO;
uniform vec2 uStretch;

const float E = 1.6;
const float BOUND = 1.5;

mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
float smin(float a, float b, float k){ float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }

float undW(vec3 q){
  float low = sin(q.x * 2.2 + uTime * 0.35) * sin(q.y * 2.0 - uTime * 0.27 + q.z * 0.8);
  float high = sin(q.z * 3.9 + q.x * 1.7 - uTime * 0.45) * sin(q.y * 3.3 + uTime * 0.31);
  return 0.62 * low + 0.38 * high;
}
float breathe(){ return 0.8 + 0.2 * sin(uTime * 0.6); }
vec3 local(vec3 p){
  vec3 q = p;
  q.xz = rot(uRot) * q.xz;
  q.xy = rot(-0.1396) * q.xy;
  return q;
}

float map(vec3 p){
  vec3 q = local(p);
  vec3 r = vec3(1.05, 0.955, 0.955);
  float k0 = length(q / r), k1 = length(q / (r * r));
  float d = k0 * (k0 - 1.0) / k1 - 0.045 * breathe() * undW(q);
  float s = length(uStretch);
  if (s > 0.002) {
    vec3 dir = vec3(uStretch / s, 0.0);
    float rt = 0.5 * s;
    float c = 1.0 + 0.18 * s - rt;
    d = smin(d, length(p - dir * c) - rt, 0.3);
  }
  return d;
}

vec3 normalAt(vec3 p){
  vec2 e = vec2(1.0, -1.0) * 0.004;
  return normalize(e.xyy * map(p + e.xyy) + e.yyx * map(p + e.yyx) + e.yxy * map(p + e.yxy) + e.xxx * map(p + e.xxx));
}

vec3 ramp(float v){
  v = clamp(v, 0.0, 1.0);
  vec3 c0 = vec3(0.878, 0.541, 0.306);
  vec3 c1 = vec3(0.835, 0.416, 0.306);
  vec3 c2 = vec3(0.678, 0.227, 0.424);
  vec3 c3 = vec3(0.427, 0.290, 0.494);
  vec3 c4 = vec3(0.624, 0.714, 0.741);
  vec3 c5 = vec3(0.839, 0.867, 0.878);
  vec3 c6 = vec3(0.949, 0.894, 0.902);
  vec3 c = mix(c0, c1, smoothstep(0.00, 0.22, v));
  c = mix(c, c2, smoothstep(0.22, 0.40, v));
  c = mix(c, c3, smoothstep(0.40, 0.55, v));
  c = mix(c, c4, smoothstep(0.55, 0.72, v));
  c = mix(c, c5, smoothstep(0.72, 0.88, v));
  return mix(c, c6, smoothstep(0.88, 1.0, v));
}

void main(){
  vec2 xy = (gl_FragCoord.xy / uRes - 0.5) * 2.0 * E;
  float r2 = dot(xy, xy);
  if (r2 > BOUND * BOUND) { gl_FragColor = vec4(0.0); return; }

  float zStart = sqrt(BOUND * BOUND - r2);
  vec3 ro = vec3(xy, zStart);
  float t = 0.0, minD = 1e3;
  bool hit = false;
  for (int i = 0; i < 64; i++) {
    if (float(i) >= uSteps) break;
    float d = map(ro + vec3(0.0, 0.0, -t));
    minD = min(minD, d);
    if (d < 0.002) { hit = true; break; }
    t += d * 0.85;
    if (t > 2.0 * zStart) break;
  }

  vec3 orange = vec3(0.878, 0.541, 0.306);
  if (!hit && minD < 0.012) hit = true;
  if (!hit) {
    gl_FragColor = vec4(0.0);
    return;
  }

  vec3 p = ro + vec3(0.0, 0.0, -t);
  vec3 n = normalAt(p);
  float facing = clamp(n.z, 0.0, 1.0);
  vec3 light = normalize(vec3(-0.5, 0.6, 0.65));
  float key = clamp(dot(n, light) * 0.5 + 0.5, 0.0, 1.0);
  float v = facing * (0.52 + 0.48 * key);

  float ao = 1.0;
  if (uAO > 0.5) {
    float occ = 0.0, w = 1.0;
    for (int i = 1; i < 6; i++) {
      float h = 0.03 + 0.09 * float(i);
      occ += (h - map(p + n * h)) * w;
      w *= 0.72;
    }
    ao = clamp(1.0 - 3.2 * occ, 0.0, 1.0);
  }
  float hollow = smoothstep(0.1, -0.6, undW(local(p))) * breathe();
  v = mix(v, 0.5, clamp((1.0 - ao) * 0.9 + hollow * 0.6, 0.0, 1.0));
  v += 0.022 * sin(v * 52.0);

  vec3 col = ramp(v) * mix(0.28, 1.0, ao) * mix(1.0, 0.5, hollow);

  float s = length(uStretch);
  if (s > 0.002) {
    float side = smoothstep(0.1, 0.95, dot(normalize(p), vec3(uStretch / s, 0.0)));
    float heat = clamp(s, 0.0, 1.0) * side;
    col = mix(col, mix(orange, vec3(0.949, 0.894, 0.902), facing), heat * 0.4);
  }

  float alpha = smoothstep(0.0, 0.12, facing);
  gl_FragColor = vec4(col * alpha, alpha);
}`;

const E = 1.6;
const SPRING_W = 7.5;
const SPRING_ZETA = 0.55;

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

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

interface Options {
  stage: HTMLElement;
  canvas: HTMLCanvasElement;
  anchor: HTMLElement | null;
  rtl: boolean;
  fallbackSrc: string;
}

export function initThermal({ stage, canvas, anchor, rtl, fallbackSrc }: Options) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const lowEnd = isLowEnd();
  const scale = lowEnd ? 0.35 : 0.5;

  const home = { cx: 0, cy: 0, diameter: 0, side: 0, baseOpacity: 1, mobile: false };
  const view = { cx: 0, cy: 0, radius: 0 };

  const layout = () => {
    const vw = innerWidth, vh = innerHeight;
    home.mobile = vw < 700;
    home.diameter = home.mobile ? vw * 0.64 : Math.min(vw * 0.43, vh * 0.85);
    home.side = home.diameter * E;
    home.baseOpacity = home.mobile ? 0.8 : 1;
    home.cx = home.mobile ? vw / 2 : vw * (rtl ? 0.27 : 0.73);
    const rect = anchor?.getBoundingClientRect();
    const docCenter = rect ? rect.top + scrollY + rect.height / 2 : vh * 0.42;
    home.cy = home.mobile ? 64 + home.diameter / 2 : Math.min(docCenter, vh * 0.6);
    Object.assign(stage.style, {
      width: `${home.side}px`,
      height: `${home.side}px`,
      left: `${home.cx - home.side / 2}px`,
      top: `${home.cy - home.side / 2}px`,
    });
  };

  const applyScroll = () => {
    const vh = innerHeight;
    const p = reduced ? 0 : smooth(0, vh * 0.9, scrollY);
    const sc = 1 - 0.4 * p;
    const dx = (rtl ? -1 : 1) * p * innerWidth * 0.04;
    const dy = -p * vh * 0.16;
    const dim = reduced ? 1 : 1 - 0.55 * clamp01(scrollY / (vh * 1.4));
    stage.style.transform = `translate3d(${dx}px, ${dy}px, 0) scale(${sc})`;
    stage.style.opacity = String(home.baseOpacity * dim);
    view.cx = home.cx + dx;
    view.cy = home.cy + dy;
    view.radius = (home.diameter / 2) * sc;
  };

  const showStatic = () => {
    const img = new Image();
    img.src = fallbackSrc;
    img.alt = '';
    img.className = 'blob-canvas';
    stage.replaceChildren(img);
  };

  const gl = canvas.getContext('webgl', { antialias: false, alpha: true, premultipliedAlpha: true, powerPreference: 'low-power', preserveDrawingBuffer: true });
  const vs = gl && compile(gl, gl.VERTEX_SHADER, VERT);
  const fs = gl && compile(gl, gl.FRAGMENT_SHADER, FRAG);
  const program = gl && vs && fs ? gl.createProgram() : null;
  if (gl && program && vs && fs) {
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
  }
  if (!gl || !program || !gl.getProgramParameter(program, gl.LINK_STATUS)) {
    layout();
    applyScroll();
    showStatic();
    addEventListener('resize', () => { layout(); applyScroll(); });
    addEventListener('scroll', applyScroll, { passive: true });
    return false;
  }
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(program, 'p');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const u = (name: string) => gl.getUniformLocation(program, name);
  const uRes = u('uRes'), uTime = u('uTime'), uRot = u('uRot'), uSteps = u('uSteps'), uAO = u('uAO'), uStretch = u('uStretch');

  const spring = { x: 0, y: 0, vx: 0, vy: 0 };
  const target = { x: 0, y: 0 };
  const pointer = { x: -9999, y: -9999, active: false, touch: false };
  let raf = 0, last = 0, drawn = 0;
  const frameMs = lowEnd ? 1000 / 30 : 1000 / 60;

  const resize = () => {
    layout();
    applyScroll();
    const px = Math.max(2, Math.round(home.side * scale));
    canvas.width = px;
    canvas.height = px;
    gl.viewport(0, 0, px, px);
  };

  const updateTarget = () => {
    if (!pointer.active || reduced) { target.x = target.y = 0; return; }
    const vx = (pointer.x - view.cx) / view.radius;
    const vy = -(pointer.y - view.cy) / view.radius;
    const dist = Math.hypot(vx, vy) || 1;
    const near = smooth(3.2, 1.3, dist) * smooth(0.15, 0.7, dist);
    target.x = (vx / dist) * near;
    target.y = (vy / dist) * near;
  };

  const step = (dt: number) => {
    const w2 = SPRING_W * SPRING_W, damp = 2 * SPRING_ZETA * SPRING_W;
    for (const axis of ['x', 'y'] as const) {
      const v = axis === 'x' ? 'vx' : 'vy';
      spring[v] += (-w2 * (spring[axis] - target[axis]) - damp * spring[v]) * dt;
      spring[axis] += spring[v] * dt;
    }
    const mag = Math.hypot(spring.x, spring.y);
    if (mag > 1.15) { spring.x *= 1.15 / mag; spring.y *= 1.15 / mag; }
  };

  const draw = (now: number) => {
    gl.uniform2f(uRes, canvas.width, canvas.height);
    gl.uniform1f(uTime, reduced ? 14 : now / 1000);
    gl.uniform1f(uRot, reduced ? 0.55 : 0.55 + now / 1000 * 0.03 + scrollY * 0.0012);
    gl.uniform1f(uSteps, lowEnd ? 40 : 64);
    gl.uniform1f(uAO, lowEnd ? 0 : 1);
    gl.uniform2f(uStretch, spring.x, spring.y);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  const loop = (now: number) => {
    raf = requestAnimationFrame(loop);
    if (now - last < frameMs) return;
    const dt = Math.min(0.033, (now - (drawn || now)) / 1000);
    last = now;
    drawn = now;
    updateTarget();
    step(dt);
    draw(now);
  };
  const start = () => { if (!raf) { drawn = 0; raf = requestAnimationFrame(loop); } };
  const stop = () => { cancelAnimationFrame(raf); raf = 0; };

  resize();
  draw(performance.now());
  addEventListener('resize', () => { resize(); draw(performance.now()); });
  addEventListener('scroll', applyScroll, { passive: true });
  if (reduced) return true;

  addEventListener('pointermove', (e) => {
    pointer.touch = e.pointerType === 'touch';
    pointer.x = e.clientX;
    pointer.y = e.clientY;
    pointer.active = !pointer.touch || e.buttons > 0 || pointer.active;
  }, { passive: true });
  addEventListener('pointerdown', (e) => {
    pointer.x = e.clientX; pointer.y = e.clientY; pointer.active = true;
  }, { passive: true });
  const release = (e: PointerEvent) => { if (e.pointerType === 'touch') pointer.active = false; };
  addEventListener('pointerup', release);
  addEventListener('pointercancel', release);
  document.addEventListener('pointerleave', () => { pointer.active = false; });
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
  start();
  return true;
}
