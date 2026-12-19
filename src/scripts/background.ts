const VERT = `attribute vec2 a; void main() { gl_Position = vec4(a, 0.0, 1.0); }`;

const FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 uRes;
uniform vec2 uPtr;
uniform float uTime, uSv, uCool, uFlip, uM, uBloom;

const vec3 BG = vec3(0.02745);
const vec3 VIOLET = vec3(0.294, 0.227, 0.541);
const vec3 MAGENTA = vec3(0.698, 0.271, 0.478);
const vec3 CORAL = vec3(0.851, 0.467, 0.416);
const vec3 ORANGE = vec3(0.80, 0.62, 0.55);
const vec3 ICE = vec3(0.561, 0.702, 0.780);
const vec3 PALE = vec3(0.86, 0.82, 0.77);

float fld(vec2 q, float A, vec2 c, vec2 r, float ang, float k) {
  float w = 6.2831853 / 85.0 * uTime;
  c += 0.018 * vec2(sin(w + k * 1.7), cos(w + k * 2.3));
  r *= 1.32 * (1.0 + 0.07 * sin(w + k * 2.1));
  vec2 d = q - vec2(c.x * A, c.y);
  float cs = cos(ang), sn = sin(ang);
  vec2 u = vec2(cs * d.x + sn * d.y, -sn * d.x + cs * d.y) / r;
  return exp(-0.5 * dot(u, u));
}

vec3 ramp(float h) {
  vec3 c = BG;
  c = mix(c, mix(VIOLET, ICE, 0.26), smoothstep(0.0, 0.26, h));
  c = mix(c, MAGENTA, smoothstep(0.26, 0.55, h));
  c = mix(c, CORAL, smoothstep(0.55, 0.82, h));
  c = mix(c, ORANGE, smoothstep(0.82, 1.0, h));
  return mix(c, PALE, smoothstep(1.0, 1.25, h));
}

float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

void main() {
  float A = uRes.x / uRes.y;
  vec2 uv = gl_FragCoord.xy / uRes;
  vec2 pm = vec2(mix(uv.x, 1.0 - uv.x, uFlip), uv.y);
  pm.y -= 0.18 * uSv;
  pm.x += 0.05 * uSv;
  vec2 s = pm - 0.5;
  float ra = 0.1 * uSv;
  s = vec2(cos(ra) * s.x - sin(ra) * s.y, sin(ra) * s.x + cos(ra) * s.y);
  vec2 q = (s + 0.5) * vec2(A, 1.0);
  float w = 6.2831853 / 85.0 * uTime;
  q += 0.05 * vec2(sin(q.y * 2.6 + w + 1.0), cos(q.x * 2.2 - w));
  q += 0.025 * vec2(sin(q.y * 5.1 - w * 1.5), cos(q.x * 4.3 + w * 1.5 + 2.0));

  q.y += 0.07 * uM;

  float body = fld(q, A, mix(vec2(0.28, 0.35), vec2(0.62, 0.10), uM), mix(vec2(0.46, 0.18), vec2(0.40, 0.14), uM), 0.38, 1.0);
  float hot = fld(q, A, mix(vec2(0.37, 0.28), vec2(0.70, 0.05), uM), mix(vec2(0.28, 0.10), vec2(0.24, 0.075), uM), 0.38, 2.0);
  float core = fld(q, A, mix(vec2(0.42, 0.30), vec2(0.78, 0.03), uM), mix(vec2(0.10, 0.05), vec2(0.08, 0.04), uM), 0.38, 3.0);
  float rim = fld(q, A, mix(vec2(0.26, 0.48), vec2(0.66, 0.24), uM), mix(vec2(0.36, 0.06), vec2(0.28, 0.05), uM), 0.38, 4.0);
  float low = fld(q, A, mix(vec2(0.06, -0.02), vec2(0.28, -0.02), uM), mix(vec2(0.26, 0.10), vec2(0.24, 0.09), uM), 0.3, 5.0);
  float haze = fld(q, A, mix(vec2(0.46, 0.10), vec2(0.78, 0.04), uM), mix(vec2(0.22, 0.08), vec2(0.18, 0.07), uM), 0.2, 6.0);
  float cut = fld(q, A, mix(vec2(0.17, 0.11), vec2(0.14, 0.07), uM), mix(vec2(0.30, 0.04), vec2(0.26, 0.035), uM), 0.3, 7.0);
  float glow = fld(q, A, vec2(0.0, 1.0), mix(vec2(0.32, 0.22), vec2(0.26, 0.13), uM), 0.0, 8.0);

  float h = 0.50 * body + 0.38 * hot + 0.28 * core + 0.50 * low + 0.34 * haze - 0.40 * cut;

  vec2 pd = (uv - uPtr) * vec2(A, 1.0);
  float sg = 0.1 * max(A, 1.0);
  h += 0.28 * uBloom * exp(-0.5 * dot(pd, pd) / (sg * sg));

  float hk = h - 0.09;
  h = 0.5 * (hk + sqrt(hk * hk + 0.006)) * (1.0 - 0.3 * uCool);
  vec3 col = ramp(h);
  col += mix(VIOLET, ICE, 0.55) * rim * 0.30 * (1.0 - smoothstep(0.3, 0.8, h));
  col += VIOLET * glow * 0.38;
  col = mix(col, col * vec3(0.80, 0.90, 1.12), uCool);
  vec3 e = col - BG;
  e = mix(vec3(dot(e, vec3(0.299, 0.587, 0.114))), e, 0.65) * 0.75;
  col = mix(BG + e, BG, 0.93 * smoothstep(0.02, 0.55, uSv));
  col += (hash(gl_FragCoord.xy + fract(uTime)) - 0.5) / 128.0;
  gl_FragColor = vec4(col, 1.0);
}
`;

export interface BackgroundOptions {
  canvas: HTMLCanvasElement;
  rtl: boolean;
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function compile(gl: WebGLRenderingContext, type: number, src: string) {
  const shader = gl.createShader(type)!;
  gl.shaderSource(shader, src);
  gl.compileShader(shader);
  return shader;
}

async function waitForProgram(gl: WebGLRenderingContext, program: WebGLProgram) {
  const ext = gl.getExtension('KHR_parallel_shader_compile');
  if (!ext) return;
  while (!gl.getProgramParameter(program, ext.COMPLETION_STATUS_KHR)) {
    await new Promise((resolve) => requestAnimationFrame(resolve));
  }
}

export async function initBackground({ canvas, rtl }: BackgroundOptions): Promise<boolean> {
  const gl = canvas.getContext('webgl', { antialias: false, alpha: false });
  if (!gl) return false;
  const vs = compile(gl, gl.VERTEX_SHADER, VERT);
  const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG);
  const program = gl.createProgram()!;
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  await waitForProgram(gl, program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return false;
  gl.useProgram(program);

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const attr = gl.getAttribLocation(program, 'a');
  gl.enableVertexAttribArray(attr);
  gl.vertexAttribPointer(attr, 2, gl.FLOAT, false, 0, 0);

  const u = (name: string) => gl.getUniformLocation(program, name);
  const uRes = u('uRes'), uPtr = u('uPtr'), uTime = u('uTime'), uSv = u('uSv');
  const uCool = u('uCool'), uFlip = u('uFlip'), uM = u('uM'), uBloom = u('uBloom');

  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const lowEnd = (navigator.hardwareConcurrency ?? 8) <= 4 || ((navigator as any).deviceMemory ?? 8) <= 4;
  const scale = lowEnd ? 0.33 : 0.45;
  const frameGap = lowEnd ? 1000 / 20 : 1000 / 30;

  let width = innerWidth;
  let height = innerHeight;
  const resize = () => {
    canvas.width = Math.max(2, Math.round(innerWidth * scale));
    canvas.height = Math.max(2, Math.round(innerHeight * scale));
    gl.viewport(0, 0, canvas.width, canvas.height);
    width = innerWidth;
    height = innerHeight;
  };
  resize();

  let scroll = 0;
  let scrollTarget = 0;
  let bloom = 0;
  let pressed = false;
  let lastMove = -1e9;
  const ptr = { x: 0.5, y: 0.5 };
  const ptrTarget = { x: 0.5, y: 0.5 };

  if (!reduced) {
    addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch' && !pressed) return;
      ptrTarget.x = e.clientX / width;
      ptrTarget.y = 1 - e.clientY / height;
      lastMove = performance.now();
    }, { passive: true });
    addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch') return;
      pressed = true;
      ptrTarget.x = ptr.x = e.clientX / width;
      ptrTarget.y = ptr.y = 1 - e.clientY / height;
    }, { passive: true });
    const release = () => { pressed = false; };
    addEventListener('pointerup', release, { passive: true });
    addEventListener('pointercancel', release, { passive: true });
    addEventListener('scroll', () => { scrollTarget = scrollY / innerHeight; }, { passive: true });
    scrollTarget = scrollY / innerHeight;
    scroll = scrollTarget;
  }

  const draw = (time: number) => {
    const aspect = width / height;
    gl.uniform2f(uRes, canvas.width, canvas.height);
    gl.uniform2f(uPtr, ptr.x, ptr.y);
    gl.uniform1f(uTime, time);
    gl.uniform1f(uSv, scroll);
    gl.uniform1f(uCool, smooth(0, 2.5, scroll));
    gl.uniform1f(uFlip, rtl ? 0 : 1);
    gl.uniform1f(uM, 1 - smooth(0.75, 1.05, aspect));
    gl.uniform1f(uBloom, bloom);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  let resizeQueued = false;
  addEventListener('resize', () => {
    if (resizeQueued) return;
    resizeQueued = true;
    requestAnimationFrame(() => {
      resizeQueued = false;
      if (innerWidth === width && Math.abs(innerHeight - height) < 120) return;
      resize();
      if (reduced) draw(9);
    });
  });

  if (reduced) {
    let queued = false;
    addEventListener('scroll', () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => {
        queued = false;
        scroll = scrollY / innerHeight;
        draw(9);
      });
    }, { passive: true });
    scroll = scrollY / innerHeight;
    draw(9);
    return true;
  }

  let last = performance.now();
  let lastDraw = 0;
  let running = true;
  const frame = (now: number) => {
    if (!running) return;
    requestAnimationFrame(frame);
    if (now - lastDraw < frameGap - 2) return;
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    lastDraw = now;
    const active = pressed || now - lastMove < 140;
    bloom = active ? bloom + (1 - bloom) * (1 - Math.exp(-dt / 0.2)) : bloom * Math.exp(-dt / 0.5);
    const follow = 1 - Math.exp(-dt / 0.12);
    ptr.x += (ptrTarget.x - ptr.x) * follow;
    ptr.y += (ptrTarget.y - ptr.y) * follow;
    scroll += (scrollTarget - scroll) * (1 - Math.exp(-dt * 6));
    draw(now / 1000 + 6);
  };
  requestAnimationFrame(frame);

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      running = false;
    } else if (!running) {
      running = true;
      last = performance.now();
      requestAnimationFrame(frame);
    }
  });
  return true;
}
