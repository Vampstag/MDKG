// Ink title: where the pointer crosses the hero title, the letters melt like wet ink, drawn along
// the pointer's path into drops, then settle back into type.
//
// The title stays real text. While the pointer is near it, a WebGL canvas laid exactly over the
// words takes over drawing them, and the text itself is made transparent; once the ink has settled
// the canvas steps aside again. The canvas only covers the title and a margin around it.
//
// Two passes per frame. A small "field" texture keeps where the pointer has moved and how fast:
// each frame it fades a little and the pointer adds a soft splat of its velocity. The title pass
// reads the type from a texture of the words, smears it along that velocity, and thickens the
// smear (a soft blur pushed through a threshold), which is what makes the strokes pool into drops.

const VERT = `attribute vec2 p; varying vec2 uv; void main() { uv = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }`;

const FIELD = `precision highp float;
uniform sampler2D prev; uniform vec2 mouse, vel; uniform float radius, aspect, decay;
varying vec2 uv;
void main() {
    vec2 v0 = texture2D(prev, uv).rg * 2. - 1.;
    vec4 a = texture2D(prev, uv - v0 * .004);
    vec2 v = a.rg * 2. - 1.;
    vec2 d = uv - mouse; d.x *= aspect;
    float g = exp(-dot(d, d) / (radius * radius));
    v = v * decay + vel * g;
    v *= smoothstep(0., .04, length(v));
    float ink = max(a.b * decay, g * clamp(length(vel) * 3., 0., 1.));
    gl_FragColor = vec4(clamp(v, -1., 1.) * .5 + .5, ink, 1.);
}`;

const TITLE = `precision highp float;
uniform sampler2D text, field; uniform vec2 reach, spread, res; uniform vec3 color;
varying vec2 uv;
float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + 1.), f.x), f.y);
}
// Paper fibre: a few octaves of value noise, stretched a little across, like the grain of a sheet.
float fibre(vec2 p) { p.x *= .7; return vn(p) * .5 + vn(p * 2.03) * .26 + vn(p * 4.1) * .15 + vn(p * 8.3) * .09; }
void main() {
    vec4 f = texture2D(field, uv);
    vec2 v = f.rg * 2. - 1.;
    float ink = clamp(f.b * 1.3, 0., 1.);
    float base = texture2D(text, uv).a;
    if (ink < .004) { gl_FragColor = vec4(color * base, base); return; }
    vec2 px = uv * res;
    float n = fibre(px / 7.), grain = h(floor(px));
    // Diffusion, not a copy: the type is averaged back along the pointer's path, so it thins as it
    // travels instead of being dragged whole.
    vec2 dir = v * reach * ink;
    float smear = 0., wsum = 0.;
    for (int i = 0; i < 10; i++) {
        float t = float(i) / 9., w = 1. - t * .55;
        smear += texture2D(text, uv - dir * t).a * w; wsum += w;
    }
    smear /= wsum;
    // Bleed: the ink wicks outward by an uneven reach, longer where the fibres run.
    float soft = 0.;
    for (int i = 0; i < 12; i++) {
        float a = float(i) * .5236 + n * 2.5, r = .55 + n * 1.1;
        soft += texture2D(text, uv - dir * .45 + vec2(cos(a), sin(a)) * spread * ink * r).a;
    }
    soft /= 12.;
    float body = max(smear * 1.12, soft * 1.3);
    // The fibres decide where the ink stops: a ragged edge, with a thin speckled fringe past it.
    float thr = .36 + (n - .5) * .5 + (grain - .5) * .1;
    float wet = smoothstep(thr - .05, thr + .05, body);
    float fringe = smoothstep(thr - .24, thr - .05, body) * step(.5, grain) * .6;
    // Pooling: dense where the ink is thick, a shade lighter where it is spread thin.
    float tone = mix(.8, 1., smoothstep(.45, .9, body));
    float inked = max(wet, fringe) * tone;
    float a = mix(base, max(base * (1. - ink * .92), inked), smoothstep(0., .25, ink));
    gl_FragColor = vec4(color * a, a);
}`;

export function createInk(pin, title, words, color = [17 / 255, 17 / 255, 16 / 255]) {
    const canvas = document.createElement('canvas');
    canvas.className = 'x-ink';
    canvas.setAttribute('aria-hidden', 'true');
    const gl = canvas.getContext('webgl', { premultipliedAlpha: true, antialias: false });
    if (!gl) return { frame() {} };
    pin.append(canvas);

    const compile = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const program = (frag) => {
        const p = gl.createProgram();
        gl.attachShader(p, compile(gl.VERTEX_SHADER, VERT));
        gl.attachShader(p, compile(gl.FRAGMENT_SHADER, frag));
        gl.linkProgram(p);
        const u = {};
        const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
        for (let i = 0; i < n; i++) { const name = gl.getActiveUniform(p, i).name; u[name] = gl.getUniformLocation(p, name); }
        return { p, u };
    };
    const fieldProg = program(FIELD), titleProg = program(TITLE);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    const texture = () => {
        const t = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        return t;
    };
    const textTex = texture();
    let fields = [], fw = 1, fh = 1;
    const makeFields = () => {
        fields.forEach((f) => { gl.deleteTexture(f.t); gl.deleteFramebuffer(f.b); });
        const blank = new Uint8Array(fw * fh * 4);
        for (let i = 0; i < blank.length; i += 4) { blank[i] = blank[i + 1] = 128; blank[i + 3] = 255; }
        fields = [0, 1].map(() => {
            const t = texture();
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, fw, fh, 0, gl.RGBA, gl.UNSIGNED_BYTE, blank);
            const b = gl.createFramebuffer();
            gl.bindFramebuffer(gl.FRAMEBUFFER, b);
            gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
            return { t, b };
        });
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    };

    // The words as type, drawn where the page lays them out, so the hand-over is invisible.
    const paper = document.createElement('canvas'), pen = paper.getContext('2d');
    let box = { x: 0, y: 0, w: 1, h: 1 }, size = 100, dpr = 1;
    const layout = () => {
        const pr = pin.getBoundingClientRect(), tr = title.getBoundingClientRect();
        const cs = getComputedStyle(title);
        size = parseFloat(cs.fontSize);
        const pad = size * .6;
        box = { x: tr.left - pr.left - pad, y: tr.top - pr.top - pad, w: tr.width + pad * 2, h: tr.height + pad * 2 };
        dpr = Math.min(devicePixelRatio || 1, 1.5);
        canvas.width = paper.width = Math.round(box.w * dpr);
        canvas.height = paper.height = Math.round(box.h * dpr);
        Object.assign(canvas.style, { left: `${box.x}px`, top: `${box.y}px`, width: `${box.w}px`, height: `${box.h}px` });
        pen.setTransform(dpr, 0, 0, dpr, 0, 0);
        pen.clearRect(0, 0, box.w, box.h);
        pen.font = `${cs.fontWeight === '500' ? 500 : cs.fontWeight} ${size}px Inter, sans-serif`;
        pen.textBaseline = 'alphabetic';
        pen.fillStyle = '#000';
        const ascent = pen.measureText('H').fontBoundingBoxAscent;
        const range = document.createRange();
        words.forEach((word) => {
            range.selectNodeContents(word);
            const r = range.getClientRects()[0];
            if (!r) return;
            // Canvas and page do not track letters quite alike, so the spacing is set per word to
            // land the word at exactly the width the page gives it.
            const t = word.textContent.toUpperCase();
            pen.letterSpacing = '0px';
            pen.letterSpacing = `${(r.width - pen.measureText(t).width) / t.length}px`;
            pen.fillText(t, r.left - pr.left - box.x, r.top - pr.top - box.y + ascent);
        });
        gl.bindTexture(gl.TEXTURE_2D, textTex);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, paper);
        fw = Math.max(8, Math.round(box.w / 3)); fh = Math.max(8, Math.round(box.h / 3));
        makeFields();
    };

    let mx = -1e4, my = -1e4, px = mx, py = my, on = false, quiet = 0, stale = true;
    addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') { mx = e.clientX; my = e.clientY; } }, { passive: true });
    addEventListener('resize', () => { stale = true; });
    document.fonts.ready.then(() => { stale = true; });

    const show = (yes) => {
        if (on === yes) return;
        on = yes;
        canvas.style.visibility = yes ? 'visible' : 'hidden';
        title.style.color = yes ? 'transparent' : '';
    };

    // ready: the title sits still and in its resting weight; otherwise the type is left to the page.
    function frame(ready) {
        if (!ready) { show(false); stale = true; px = mx; py = my; return; }
        if (stale) { layout(); stale = false; }
        const pr = pin.getBoundingClientRect();
        const x = mx - pr.left - box.x, y = my - pr.top - box.y;
        const near = x > -40 && y > -40 && x < box.w + 40 && y < box.h + 40;
        if (!on && !near) { px = mx; py = my; return; }
        const dx = mx - px, dy = my - py; px = mx; py = my;
        const vel = [Math.max(-1, Math.min(1, dx / (size * .35))), Math.max(-1, Math.min(1, -dy / (size * .35)))];
        const moving = Math.abs(dx) + Math.abs(dy) > .5;
        quiet = moving && near ? 0 : quiet + 1;
        if (quiet > 90) { show(false); return; }

        // Field: fade, carry, and add the pointer's splat.
        const [a, b] = fields;
        gl.useProgram(fieldProg.p);
        gl.bindFramebuffer(gl.FRAMEBUFFER, b.b);
        gl.viewport(0, 0, fw, fh);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, a.t);
        gl.uniform1i(fieldProg.u.prev, 0);
        gl.uniform2f(fieldProg.u.mouse, x / box.w, 1 - y / box.h);
        gl.uniform2f(fieldProg.u.vel, near ? vel[0] : 0, near ? vel[1] : 0);
        gl.uniform1f(fieldProg.u.radius, size * .3 / box.h);
        gl.uniform1f(fieldProg.u.aspect, box.w / box.h);
        gl.uniform1f(fieldProg.u.decay, .935);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        fields = [b, a];

        // Title: the type, smeared and pooled where the field says.
        gl.useProgram(titleProg.p);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, textTex);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, b.t);
        gl.uniform1i(titleProg.u.text, 0);
        gl.uniform1i(titleProg.u.field, 1);
        gl.uniform2f(titleProg.u.reach, size * .4 / box.w, size * .4 / box.h);
        gl.uniform2f(titleProg.u.spread, size * .1 / box.w, size * .1 / box.h);
        gl.uniform3fv(titleProg.u.color, color);
        gl.uniform2f(titleProg.u.res, box.w, box.h);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        show(true);
    }
    return { frame };
}
