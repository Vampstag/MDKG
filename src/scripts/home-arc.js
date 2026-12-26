// The arc of clips. One card leads, the rest step down in size and lean back along the curve.
// Widths follow a bell curve around the lead; its integral gives every edge directly, so the gaps
// stay even at any moment of a turn.
const erf = (x) => {
    const t = 1 / (1 + .3275911 * Math.abs(x));
    const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - .284496736) * t + .254829592) * t * Math.exp(-x * x);
    return x < 0 ? -y : y;
};
const edge = (d, slim, wide) => slim * d + (wide - slim) * Math.sqrt(Math.PI) / (2 * Math.sqrt(.75)) * erf(Math.sqrt(.75) * d);
const mod = (a, n) => ((a % n) + n) % n;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function createArc(root, caption, titleBottom, still) {
    const items = [...root.children].map((el) => ({ el, video: el.querySelector('video') }));
    const N = items.length, name = caption.querySelector('b'), role = caption.querySelector('span'), wrap = (d) => mod(d + N / 2, N) - N / 2;
    let W, H, top, u = 0, goal = 0, vel = 0, lean = 0, rest = 0, clock = 0, drag = null, moved = false, lead = -1, box;
    const size = () => { W = root.clientWidth; H = root.clientHeight; top = titleBottom(); };
    size();

    const play = ({ video }, on) => {
        if (!video || still) return;
        if (on && video.paused) { if (!video.src) video.src = video.dataset.src; video.play().catch(() => {}); }
        else if (!on && !video.paused) video.pause();
    };

    // open: 0 at rest, 1 when the showreel fills the screen
    function draw(dt, scrolled, open) {
        clock += dt;
        if (!drag) {
            if (scrolled) {
                // Scrolling into the showreel: the lead squares up at once, so the reel opens from a
                // card that sits straight where the reel expects it.
                goal = Math.round(goal);
                u += (goal - u) * Math.min(1, dt * 16); vel = 0; rest = clock;
            } else {
                if (!still && clock - rest > 2.8) { goal = Math.round(goal) + 1; rest = clock; }
                vel += ((goal - u) * 42 - vel * 12.4) * dt;
                u += vel * dt;
            }
        }
        lean += (clamp(vel * .12, -1, 1) - lean) * (scrolled ? .3 : .12);
        const phone = W < 768, foot = phone ? 148 : 120; // phones leave a row for the floating widget
        // The space left by the title (or the menu) decides how tall the lead may be; .035 leaves room for corners rising mid-turn.
        const tall = Math.max(110, Math.min(H * (phone ? .5 : .52), H - top - foot - H * .035, phone ? W : 1e4));
        const y = H - foot - tall, R = Math.max(W * (phone ? 1.7 : .78), 980), wide = tall * .8;
        const slim = phone ? W * .19 : Math.min(W * .082, tall * .42), gap = phone ? 12 : 18;
        const inner = R / (R - tall * .5); // lower corners sit on a tighter circle: open the spacing to match
        root.style.perspective = phone ? '900px' : '1500px';
        root.style.perspectiveOrigin = `50% ${y + tall * .4}px`;
        items.forEach((it, i) => {
            const d = wrap(i - u), far = Math.abs(d), l = edge(d - .5, slim, wide), r = edge(d + .5, slim, wide);
            const w = r - l - gap, h = w * 1.25, a = (l + r) / 2 * inner / R, o = clamp((3.7 - far) * 2.5, 0, 1), s = it.el.style;
            const cx = W / 2 + Math.sin(a) * R, cy = y + tall / 2 + (1 - Math.cos(a)) * R + (tall - h) * .12 + (far > .5 ? open * H * .5 : 0);
            s.width = `${wide}px`; s.height = `${wide * 1.25}px`;
            s.transform = `translate3d(${cx - wide / 2}px, ${cy - wide * .625}px, ${-Math.min(3, far) * 46}px) rotate(${a}rad) rotateY(${clamp(d, -1, 1) * -24 - lean * 26}deg) skewX(${-lean * 9}deg) scale(${(w / wide) * (1 + Math.abs(lean) * .05)}, ${w / wide})`;
            s.zIndex = 20 - Math.round(far * 2); s.opacity = o; s.visibility = o ? 'visible' : 'hidden';
            play(it, o > 0 && open < .9 && far < (phone ? 1.6 : 3.6));
        });
        box = { x: (W - wide + gap) / 2, y: y + gap * .6, w: wide - gap, h: tall - gap * 1.2 };
        const now = mod(Math.round(u), N);
        if (now !== lead) {
            lead = now; name.textContent = items[now].el.dataset.name; role.textContent = items[now].el.dataset.role;
            items.forEach((it, i) => { it.el.tabIndex = i === now ? 0 : -1; });
        }
        return box;
    }

    root.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, u }; moved = false; });
    addEventListener('pointermove', (e) => {
        if (!drag) return;
        const n = drag.u - (e.clientX - drag.x) / (W < 768 ? 150 : 210);
        vel = (n - u) * 21 + vel * .65; u = n; moved ||= Math.abs(e.clientX - drag.x) > 6;
    });
    const drop = () => { if (!drag) return; drag = null; rest = clock; if (moved) goal = Math.round(u + clamp(vel * .22, -4, 4)); };
    addEventListener('pointerup', drop); addEventListener('pointercancel', drop);
    // A side card comes forward first; the lead opens its project.
    root.addEventListener('click', (e) => {
        const i = items.findIndex((it) => it.el.contains(e.target));
        if (!moved && i === lead) return;
        e.preventDefault(); e.stopPropagation();
        if (!moved && i >= 0) { goal = Math.round(u + wrap(i - u)); rest = clock; }
    }, true);
    root.addEventListener('dragstart', (e) => e.preventDefault());
    root.addEventListener('keydown', (e) => {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
        goal = Math.round(goal) + (e.key === 'ArrowRight' ? 1 : -1); rest = clock;
    });
    return { size, draw, stop: () => items.forEach((it) => play(it, false)), lead: () => items[lead], speed: () => lean };
}
