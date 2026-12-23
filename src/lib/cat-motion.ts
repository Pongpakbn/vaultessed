// Moves the cat pictures on the safe-to-spend card. Each picture is one finished drawing: a WebGL shader bends
// soft-edged regions of it (tail, head, ears, chest) by small amounts, each on its own rhythm, so the cat moves in
// parts without being cut into parts. Coordinates are pixels of the 1536 x 1024 originals, whatever size is loaded.

export type CatSceneName = "setup" | "on-track" | "careful" | "overspent";

type Pair = [number, number];
type Quad = [number, number, number, number];
/** region: centre and radii. pivot: what it turns around. core: share of the region that moves fully before it fades out. */
type Part = { region: Quad; pivot: Pair; a: number; sx: number; sy: number; x: number; y: number; core: number };
/** Lid line (left x, right x, left y, right y), its sag, the depth of the eye below it, and how closed it is (0 to 1). */
type Eye = [number, number, number, number, number, number, number];
type Scene = { parts: (t: number) => Part[]; eyes?: (t: number) => Eye[]; /** Where the eyelids read the fur colour. */ fur?: Pair };

const W = 1536;
const H = 1024;
const OUT_W = 660;
const OUT_H = 440;
const MAX_P = 10;
const MAX_E = 2;

const VERTEX = `#version 300 es
in vec2 a; out vec2 v; void main(){ v = vec2(a.x*.5+.5, .5-a.y*.5); gl_Position = vec4(a,0.,1.); }`;

const FRAGMENT = `#version 300 es
precision highp float; in vec2 v; out vec4 o; uniform sampler2D tex;
uniform int np, ne;
uniform vec4 region[${MAX_P}]; // centre, radii
uniform vec4 pivot[${MAX_P}];  // pivot, shift
uniform vec4 xf[${MAX_P}];     // angle, scale x, scale y, solid core
uniform vec4 eye[${MAX_E}];    // lid line: left x, right x, left y, right y
uniform vec3 lid[${MAX_E}];    // sag, depth, closed 0..1
uniform vec2 fur;              // where to read the fur colour
void main(){
  vec2 p = v * vec2(${W}., ${H}.);
  for (int i = 0; i < np; i++) {
    float w = 1. - smoothstep(xf[i].w, 1., length((p - region[i].xy) / region[i].zw));
    if (w <= 0.) continue;
    float a = -xf[i].x * w, c = cos(a), s = sin(a);
    vec2 q = p - pivot[i].xy - pivot[i].zw * w;
    q = vec2(c*q.x - s*q.y, s*q.x + c*q.y) / mix(vec2(1.), xf[i].yz, w);
    p = q + pivot[i].xy;
  }
  o = texture(tex, p / vec2(${W}., ${H}.));
  for (int i = 0; i < ne; i++) {
    float k = lid[i].z, u = (p.x - eye[i].x) / (eye[i].y - eye[i].x), c = abs(2.*u - 1.);
    if (k <= 0. || u < -.06 || u > 1.06) continue;
    float top = mix(eye[i].z, eye[i].w, u) + lid[i].x * 4.*u*(1.-u);
    float bowl = lid[i].y * sqrt(max(0., 1. - pow(min(c / 1.12, 1.), 4.)));
    // The eyelid: fur slides down over the eye, with the lash line on its lower edge.
    float line = top + k * lid[i].y * (.3 + .44 * (1. - c*c));
    float end = mix(line, top + bowl + 5., smoothstep(.7, 1., k));
    float cover = smoothstep(top - 11., top - 8., p.y) * (1. - smoothstep(end - 1., end + 1.5, p.y));
    o = mix(o, textureLod(tex, fur / vec2(${W}., ${H}.), 2.), cover);
    float thick = mix(4.6, 1.2, smoothstep(.45, .95, c));
    float ink = (1. - smoothstep(thick - 1., thick + 1., abs(p.y - line))) * (1. - smoothstep(.9, .97, c) * k);
    o = mix(o, vec4(.2, .165, .16, 1.), ink);
  }
}`;

const wave = (t: number, period: number, phase = 0) => Math.sin((t / period + phase) * Math.PI * 2);
const ease = (x: number) => x * x * (3 - 2 * x);
const since = (t: number, period: number, at: number) => (((t - at) % period) + period) % period;
/** 0 to 1 and back once per period, taking `len` seconds. */
const pulse = (t: number, period: number, at: number, len: number) => {
  const x = since(t, period, at) / len;
  return x < 1 ? ease(1 - Math.abs(2 * x - 1)) : 0;
};
/** A quick twitch that settles. */
const flick = (t: number, period: number, at: number) => {
  const x = since(t, period, at);
  return x < 1.1 ? Math.sin(x * 17) * Math.exp(-x * 4.5) * ease(Math.min(1, x * 8)) : 0;
};
const part = (region: Quad, pivot: Pair, { a = 0, sx = 1, sy = 1, x = 0, y = 0, core = 0.5 }: Partial<Omit<Part, "region" | "pivot">> = {}): Part =>
  ({ region, pivot, a: (a * Math.PI) / 180, sx, sy, x, y, core });

export const CAT_SCENES: Record<CatSceneName, Scene> = {
  setup: { parts: t => { const b = wave(t, 4.6); return [
    part([830, 430, 300, 330], [820, 690], { sy: 1 + .022 * b, sx: 1 + .008 * b, core: .35 }),
    part([500, 640, 190, 105], [720, 650], { a: 3.2 * wave(t, 6.2) + 1.2 * wave(t, 3.7, .2), core: .2 }),
    part([555, 390, 240, 220], [600, 520], { a: .9 * wave(t, 4.6, -.12), y: -3.5 * b, core: .5 }),
    part([425, 310, 100, 105], [450, 385], { a: -9 * flick(t, 7, 2.2), core: .3 }),
    part([640, 260, 95, 105], [640, 330], { a: 8 * flick(t, 9, 5.4), core: .3 }) ]; } },
  "on-track": { parts: t => { const b = wave(t, 4.2); return [
    part([760, 480, 900, 900], [760, 600], { y: 3 * b, a: .5 * wave(t, 8.4), core: .9 }),
    part([930, 440, 190, 200], [790, 560], { a: 1.3 * wave(t, 3.4), core: .3 }),
    part([720, 235, 320, 270], [750, 430], { a: 2.6 * wave(t, 7.6), x: 4 * wave(t, 7.6), y: 2.5 * wave(t, 4.2, -.15), core: .55 }),
    part([590, 130, 105, 115], [610, 215], { a: -9 * flick(t, 8, 3), core: .3 }),
    part([850, 110, 105, 115], [840, 195], { a: 9 * flick(t, 6.5, 5), core: .3 }) ]; } },
  careful: { fur: [592, 395], parts: t => { const b = wave(t, 3.4); return [
    part([905, 610, 200, 280], [810, 850], { a: 3.4 * wave(t, 4.8), core: .35 }),
    part([930, 520, 150, 150], [880, 680], { a: 4.5 * wave(t, 4.8, -.16), core: .2 }),
    part([590, 640, 260, 230], [590, 850], { sy: 1 + .012 * b, core: .4 }),
    part([590, 300, 310, 290], [590, 530], { a: 1.8 * wave(t, 6.4) + .5 * wave(t, 2.9), y: -2.5 * b, core: .6 }),
    part([420, 205, 105, 115], [440, 285], { a: -8 * flick(t, 6, 1.5) - 2 * wave(t, 6.4, .1), core: .3 }),
    part([735, 200, 105, 115], [730, 285], { a: 8 * flick(t, 7.5, 4.2) + 2 * wave(t, 6.4, .1), core: .3 }) ]; },
    eyes: t => { const k = Math.max(pulse(t, 4.4, 1, .34), pulse(t, 13.2, 1.5, .3)); return [[463, 562, 388, 376, 3, 50, k], [624, 721, 378, 368, 4, 50, k]]; } },
  overspent: { fur: [685, 410], parts: t => { const s = pulse(t, 6.4, 1, 4.2); return [
    part([1030, 540, 190, 215], [910, 790], { a: 1.8 * wave(t, 6.8), core: .3 }),
    part([1050, 470, 140, 140], [990, 620], { a: 4 * wave(t, 6.8, -.16), core: .2 }),
    part([700, 620, 210, 170], [700, 770], { sy: 1 + .016 * wave(t, 3.2) - .02 * s, core: .3 }),
    part([690, 315, 310, 285], [705, 530], { a: -.8 * wave(t, 7.4) - 1.6 * s, y: 9 * s, core: .6 }),
    part([480, 205, 105, 115], [505, 300], { a: -7 * s, core: .3 }),
    part([805, 170, 110, 120], [795, 265], { a: 6 * s + 8 * flick(t, 8.6, 6), core: .3 }),
    part([655, 857, 58, 66], [650, 900], { a: 7 * wave(t, 2.6), core: .6 }) ]; },
    eyes: t => { const k = Math.max(pulse(t, 6.4, 2.2, .9), pulse(t, 6.4, 5.6, .34)); return [[558, 652, 416, 400, 4, 47, k], [715, 812, 390, 371, 5, 51, k]]; } },
};

function compile(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  return gl.getShaderParameter(shader, gl.COMPILE_STATUS) ? shader : null;
}

/** Returns a function that draws the scene at a time in seconds, or null when WebGL 2 is not available. */
function createRenderer(canvas: HTMLCanvasElement, image: HTMLImageElement, scene: Scene): ((t: number) => void) | null {
  const gl = canvas.getContext("webgl2", { premultipliedAlpha: true });
  const vertex = gl && compile(gl, gl.VERTEX_SHADER, VERTEX);
  const fragment = gl && compile(gl, gl.FRAGMENT_SHADER, FRAGMENT);
  if (!gl || !vertex || !fragment) return null;
  const program = gl.createProgram();
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const corner = gl.getAttribLocation(program, "a");
  gl.enableVertexAttribArray(corner);
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);

  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  const at = (name: string) => gl.getUniformLocation(program, name);
  const u = { np: at("np"), ne: at("ne"), region: at("region"), pivot: at("pivot"), xf: at("xf"), eye: at("eye"), lid: at("lid"), fur: at("fur") };
  return t => {
    const parts = scene.parts(t);
    const eyes = scene.eyes?.(t) ?? [];
    gl.uniform1i(u.np, parts.length);
    gl.uniform1i(u.ne, eyes.length);
    gl.uniform4fv(u.region, parts.flatMap(p => p.region));
    gl.uniform4fv(u.pivot, parts.flatMap(p => [...p.pivot, p.x, p.y]));
    gl.uniform4fv(u.xf, parts.flatMap(p => [p.a, p.sx, p.sy, p.core]));
    if (eyes.length) {
      gl.uniform4fv(u.eye, eyes.flatMap(e => e.slice(0, 4)));
      gl.uniform3fv(u.lid, eyes.flatMap(e => e.slice(4)));
      gl.uniform2fv(u.fur, scene.fur ?? [0, 0]);
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
}

/**
 * Draws a moving copy of `image` in a canvas right after it, and hides the image while it runs. The still image stays
 * when WebGL is missing or the person asked for less motion. Nothing is drawn while the card is off screen.
 * Returns the cleanup.
 */
export function animateCat(image: HTMLImageElement, name: CatSceneName): () => void {
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
  let canvas: HTMLCanvasElement | null = null;
  let draw: ((t: number) => void) | null = null;
  let frame = 0;
  let visible = false;
  let stopped = false;

  const tick = (ms: number) => {
    draw?.(ms / 1000);
    // Swap only once a frame is on the canvas, so the cat never blinks out.
    if (canvas) canvas.style.visibility = "";
    image.style.visibility = "hidden";
    frame = requestAnimationFrame(tick);
  };
  const update = () => {
    cancelAnimationFrame(frame);
    if (stopped || !draw || calm.matches) {
      image.style.visibility = "";
      if (canvas) canvas.style.visibility = "hidden";
    } else if (visible) frame = requestAnimationFrame(tick);
  };
  const observer = new IntersectionObserver(entries => {
    visible = entries[entries.length - 1].isIntersecting;
    update();
  });
  const lost = () => {
    draw = null;
    update();
  };

  image.decode().then(() => {
    if (stopped) return;
    canvas = document.createElement("canvas");
    canvas.width = OUT_W;
    canvas.height = OUT_H;
    canvas.className = image.className;
    canvas.style.visibility = "hidden";
    canvas.addEventListener("webglcontextlost", lost);
    draw = createRenderer(canvas, image, CAT_SCENES[name]);
    if (!draw) return;
    image.after(canvas);
    observer.observe(canvas);
  }, () => { /* The picture did not load: there is nothing to move. */ });
  calm.addEventListener("change", update);

  return () => {
    stopped = true;
    update();
    observer.disconnect();
    calm.removeEventListener("change", update);
    canvas?.getContext("webgl2")?.getExtension("WEBGL_lose_context")?.loseContext();
    canvas?.remove();
  };
}
