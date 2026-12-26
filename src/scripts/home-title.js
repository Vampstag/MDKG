// The 3D hero title, on desktop and phones alike: one canvas, about fifteen draw calls, and a
// painted shine (matcap) instead of lights. The <h1> gives position and size, paints first, and
// stays visible whenever WebGL is missing.
import { CanvasTexture, ExtrudeGeometry, Group, LinearSRGBColorSpace, Mesh, MeshMatcapMaterial, PerspectiveCamera, Scene, Shape, ShapePath, WebGLRenderer } from 'three';

// A studio seen in a ball: base tone, a softbox, a rim.
function matcap([a, b, c], light, rim) {
  const el = document.createElement('canvas'); el.width = el.height = 256;
  const g = el.getContext('2d'), body = g.createRadialGradient(108, 92, 8, 128, 128, 130);
  body.addColorStop(0, a); body.addColorStop(.6, b); body.addColorStop(1, c);
  g.fillStyle = body; g.fillRect(0, 0, 256, 256);
  const arc = (r, w, from, to, col) => { for (let i = 8; i > 0; i--) { g.globalAlpha = .2; g.strokeStyle = col; g.lineWidth = w * i / 5; g.lineCap = 'round'; g.beginPath(); g.arc(128, 128, r, Math.PI * from, Math.PI * to); g.stroke(); } g.globalAlpha = 1; };
  arc(90, 22, 1.1, 1.6, light); arc(104, 10, .06, .5, rim);
  return new CanvasTexture(el);
}
function shapes(o) {
  const path = new ShapePath(), t = o.split(' '); 
  for (let i = 0; i < t.length;) {
    const op = t[i++], n = () => t[i++] / 1000;
    if (op === 'm') path.moveTo(n(), n());
    else if (op === 'l') { path.lineTo(n(), n()); }
    else if (op === 'q') { const x = n(), y = n(); path.quadraticCurveTo(n(), n(), x, y); }
  }
  return path.toShapes(false);
}
const chromeCap = () => matcap(['#fafafa', '#8f8f8f', '#0c0c0c'], '#fff', '#fff');
let can;
function usable() {
  if (can !== undefined) return can;
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) return (can = false);
  const info = gl.getExtension('WEBGL_debug_renderer_info'), name = info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : '';
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return (can = !!window.__allowSoftwareGL || !/swiftshader|llvmpipe|software|basic render/i.test(name)); // no GPU: keep the flat text
}

export async function createTitle(canvas, h1, sparks, still) {
  const font = await fetch('/assets/home-hero/inter-title.json').then(r => r.json()); await document.fonts.ready;
  const phone = innerWidth < 768;
  if (!usable()) return null;
  const gl = new WebGLRenderer({ canvas, alpha: true, antialias: true }); gl.outputColorSpace = LinearSRGBColorSpace;
  gl.setPixelRatio(Math.min(devicePixelRatio, phone ? 1.75 : 2));
  const scene = new Scene(), cam = new PerspectiveCamera(28, 1, 1, 9000);
  const ink = new MeshMatcapMaterial({ matcap: matcap(['#303030', '#101010', '#000'], '#fff', '#8c8c8c') }), chrome = new MeshMatcapMaterial({ matcap: chromeCap() });
  const bevel = { bevelEnabled: true, bevelThickness: .055, bevelSize: .042, bevelOffset: -.042, bevelSegments: phone ? 3 : 5, curveSegments: phone ? 6 : 10 }, cache = {};
  const spans = [...h1.querySelectorAll('.line')];
  const lines = spans.map(sp => {
    const line = new Group(); let pen = 0;
    for (const ch of sp.textContent) {
      const g = font.glyphs[ch];
      cache[ch] ??= new ExtrudeGeometry(shapes(g.o), { depth: .16, ...bevel }).translate(-g.ha / 2000, -.36, -.08);
      const m = new Mesh(cache[ch], ink); m.position.x = pen + g.ha / 2000; pen += g.ha / 1000 - .045; line.add(m);
    }
    line.children.forEach(m => m.position.x -= (pen + .045) / 2); scene.add(line); return line;
  });
  const st = new Shape(); [[0, 1], [.17, .17], [1, 0], [.17, -.17], [0, -1], [-.17, -.17], [-1, 0], [-.17, .17]].forEach(([x, y], i) => i ? st.lineTo(x, y) : st.moveTo(x, y)); st.closePath();
  const sg = new ExtrudeGeometry(st, { depth: .16, bevelEnabled: true, bevelThickness: .1, bevelSize: .07, bevelOffset: -.05, bevelSegments: 4 }).translate(0, 0, -.08);
  const stars = sparks.map(() => { const m = new Mesh(sg, chrome); scene.add(m); return m; });
  let W, H, Z, x = 0, y = 0, tx = 0, ty = 0; const base = [];
  function size() {
    W = canvas.clientWidth; H = canvas.clientHeight; gl.setSize(W, H, false); cam.aspect = W / H; Z = H / 2 / Math.tan(cam.fov * Math.PI / 360); cam.updateProjectionMatrix();
    const o = canvas.getBoundingClientRect(), fs = parseFloat(getComputedStyle(h1).fontSize);
    [...spans, ...sparks].forEach((el, i) => { const r = el.getBoundingClientRect(), cx = r.left - o.left + r.width / 2 - W / 2; base[i] = i < 2 ? { x: cx, y: H / 2 - (r.top - o.top + .8135 * fs) + .36 * fs, s: fs } : { x: cx, y: H / 2 - (r.top - o.top + r.height / 2), s: r.width / 2 }; });
  }
  size();
  if (!still) addEventListener('pointermove', e => { tx = e.clientX / innerWidth * 2 - 1; ty = e.clientY / innerHeight * 2 - 1; }, { passive: true });
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); h1.classList.remove('is3d'); });
  h1.classList.add('is3d'); let born = 0; const out = v => 1 - (1 - Math.min(1, Math.max(0, v))) ** 4;
  return { size, start() { born ||= performance.now(); }, draw(p) {
    const t = still ? 0 : (born ? (performance.now() - born) / 1000 : 0), e = p * p * (3 - 2 * p); x += (tx - x) * .06; y += (ty - y) * .06;
    cam.position.z = Z;
    lines.forEach((l, i) => { const b = base[i], s = i ? 1 : -1, q = e;
      l.scale.setScalar(b.s); l.position.set(b.x + s * q * W * .55, b.y + q * H * .12, q * Z * .35); l.rotation.set(-y * .16, x * .3 + s * q * .9, 0);
      l.children.forEach((m, k) => { const a = still ? 1 : out((t - .1 - (i * 3 + k) * .045) / 1.1); m.rotation.x = (1 - a) * -1.7; m.position.y = (1 - a) * -.9; m.scale.setScalar(Math.max(.001, a)); m.rotation.y = still ? 0 : Math.sin(t * .9 - k * .55 - i) * .13; }); });
    stars.forEach((m, i) => { const b = base[2 + i], a = still ? 1 : out((t - .9 - i * .15)); m.scale.setScalar(Math.max(.001, b.s * a * (1 - e))); m.position.set(b.x + x * 26 * (i ? 1 : -1), b.y + (still ? 0 : Math.sin(t * .8 + i * 2) * 7) + y * 12, 60); m.rotation.set(y * .4, (still ? .5 : t * .7) + i, 0); });
    gl.render(scene, cam);
  } };
}
