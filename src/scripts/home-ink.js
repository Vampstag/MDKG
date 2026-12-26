// Ink title: where the pointer crosses the hero title, the letters melt like wet ink, drawn along
// the pointer's path into drops, then settle back into type.
//
// The title stays real text. While the pointer is near it, a WebGL canvas laid exactly over the
// words takes over drawing them, and the text itself is made transparent; once the ink has settled
// the canvas steps aside again. The canvas only covers the title and a margin around it.
//
// Three passes per frame. A small "field" texture keeps where the pointer has moved and how fast:
// each frame it fades a little and the pointer adds a soft splat of its velocity. An "ink" texture
// holds how much ink sits on each pixel, starting as the type itself; each frame the field carries
// that ink a step along the pointer's path and lets it spread a little, so the letters themselves
// run and pool, one continuous body rather than copies of the type. Where the field has dried the
// ink drains back into the type. The last pass draws the ink with a soft edge, like ink still wet.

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

const INK = `precision highp float;
uniform sampler2D prev, text, field; uniform vec2 px, flow; uniform float settle;
varying vec2 uv;
void main() {
    vec4 f = texture2D(field, uv);
    vec2 v = f.rg * 2. - 1.;
    float wet = clamp(f.b * 1.4, 0., 1.);
    vec2 back = uv - v * flow * wet;
    float d = texture2D(prev, back).r;
    float n = texture2D(prev, back + vec2(px.x, 0.)).r + texture2D(prev, back - vec2(px.x, 0.)).r
            + texture2D(prev, back + vec2(0., px.y)).r + texture2D(prev, back - vec2(0., px.y)).r;
    d = mix(d, n * .25, .3 * wet);
    float t = texture2D(text, uv).a;
    d = max(d, t * (1. - wet));
    d = mix(d, t, settle * (1. - wet));
    gl_FragColor = vec4(d, d, d, 1.);
}`;

const TITLE = `#extension GL_OES_standard_derivatives : enable
precision highp float;
uniform sampler2D ink, text; uniform vec3 color;
varying vec2 uv;
void main() {
    float d = texture2D(ink, uv).r;
    float t = texture2D(text, uv).a;
    // The same soft edge everywhere, about two pixels, however thin the ink has been drawn out.
    float w = max(fwidth(d) * 2.4, .002);
    float wet = smoothstep(.5 - w, .5 + w, d);
    float a = mix(t, wet, smoothstep(.0, .06, abs(d - t)));
    gl_FragColor = vec4(color * a, a);
}`;

export function createInk(pin, title, words, color = [17 / 255, 17 / 255, 16 / 255]) {
    const canvas = document.createElement('canvas');
    canvas.className = 'x-ink';
    canvas.setAttribute('aria-hidden', 'true');
    const gl = canvas.getContext('webgl', { premultipliedAlpha: true, antialias: false });
    if (!gl || !gl.getExtension('OES_standard_derivatives')) return { frame() {} };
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
    const fieldProg = program(FIELD), inkProg = program(INK), titleProg = program(TITLE);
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
    let fields = [], inks = [], fw = 1, fh = 1;
    const target = (w, h, fill) => {
        const t = texture();
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, fill);
        const b = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, b);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
        return { t, b };
    };
    const makeTargets = () => {
        [...fields, ...inks].forEach((f) => { gl.deleteTexture(f.t); gl.deleteFramebuffer(f.b); });
        const blank = new Uint8Array(fw * fh * 4);
        for (let i = 0; i < blank.length; i += 4) { blank[i] = blank[i + 1] = 128; blank[i + 3] = 255; }
        fields = [0, 1].map(() => target(fw, fh, blank));
        inks = [0, 1].map(() => target(canvas.width, canvas.height, null));
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    };

    // Carry the ink one step along the field. settle 1 resets it to the type.
    function inkPass(settle) {
        const [a, b] = inks;
        gl.useProgram(inkProg.p);
        gl.bindFramebuffer(gl.FRAMEBUFFER, b.b);
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, a.t);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, textTex);
        gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, fields[0].t);
        gl.uniform1i(inkProg.u.prev, 0);
        gl.uniform1i(inkProg.u.text, 1);
        gl.uniform1i(inkProg.u.field, 2);
        gl.uniform2f(inkProg.u.px, 1 / canvas.width, 1 / canvas.height);
        gl.uniform2f(inkProg.u.flow, size * .05 / box.w, size * .05 / box.h);
        gl.uniform1f(inkProg.u.settle, settle);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        inks = [b, a];
    }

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
        makeTargets();
        inkPass(1);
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

        inkPass(.06);

        // Title: the ink, drawn with a soft wet edge.
        gl.useProgram(titleProg.p);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, inks[0].t);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, textTex);
        gl.uniform1i(titleProg.u.ink, 0);
        gl.uniform1i(titleProg.u.text, 1);
        gl.uniform3fv(titleProg.u.color, color);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        show(true);
    }
    return { frame };
}
