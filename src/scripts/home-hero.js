// The homepage hero: the split title, the arc of clips, and the hand-over to the showreel.
import { createArc } from './home-arc.js';
import { createInk } from './home-ink.js';

const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const span = (v, a, b) => Math.min(1, Math.max(0, (v - a) / (b - a)));

const $ = (s) => document.querySelector(s);
const hero = $('.x-hero'), pin = $('.x-pin'), head = $('.x-head'), title = $('.x-title'), caption = $('.x-caption');
const [first, second] = head.querySelectorAll('.x-word'), notes = $('.x-notes');
const reel = $('.x-reel'), film = reel.querySelector('video'), watch = $('.x-watch');
// On wide screens the words sit above the arc and it only keeps clear of the menu; on phones the
// words are stacked and the arc starts below them.
const arc = createArc($('.x-arc'), caption, () => innerWidth < 768 ? head.offsetTop + head.offsetHeight : 96, still);
// The words rise into place once the preloader has lifted, not behind it.
let revealed = 0;
const reveal = () => requestAnimationFrame(() => { hero.classList.add('x-in'); revealed = performance.now(); });
if (!document.getElementById('preloader')) reveal();
addEventListener('preloaderDone', reveal, { once: true });
let live = true, last = performance.now(), weight = 500;
if (!still) document.documentElement.classList.add('x-fly');

// The title melts like wet ink under a mouse (home-ink.js); not on touch, not with reduced motion.
const ink = !still && matchMedia('(hover: hover) and (pointer: fine)').matches
    ? createInk(pin, title, [...title.querySelectorAll('.x-word > span')]) : null;

const measure = () => arc.size();
new ResizeObserver(measure).observe(pin);
document.fonts.ready.then(measure);
new IntersectionObserver(([e]) => { live = e.isIntersecting; if (!live) { arc.stop(); film.pause(); } }).observe(hero);

const ease = (t) => (t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    if (!live) return;
    const W = pin.clientWidth, H = pin.clientHeight;
    const p = still ? 0 : span(-hero.getBoundingClientRect().top, 0, hero.offsetHeight - H);
    const open = ease(span(p, .04, .8)), k = 1 - open;
    let b = arc.draw(dt, p > .001, open);
    // The reel opens from where the lead card really is on screen, not where the arc means it to be.
    const lead = p > .001 && arc.lead()?.el;
    if (lead) { const r = lead.getBoundingClientRect(), q = pin.getBoundingClientRect(); b = { x: r.left - q.left, y: r.top - q.top, w: r.width, h: r.height }; }
    if (still) return;
    // Drag speed: the letters thin out while the arc is flung and fill back in as it settles.
    const w = Math.round(500 - Math.min(1, Math.abs(arc.speed())) * 300);
    if (w !== weight) { weight = w; title.style.setProperty('--w', w); }
    // The words part to the sides as the showreel opens between them.
    const part = ease(span(p, 0, .7));
    first.style.translate = `${-part * W * .55}px 0`;
    second.style.translate = `${part * W * .55}px 0`;
    caption.style.opacity = notes.style.opacity = 1 - Math.min(1, p * 8);
    // The lead card becomes the showreel: it opens from exactly where that card sits.
    // The reel wipes up inside the lead card (no cross-fade, so two pictures never sit doubled),
    // then opens out from that card to the full screen.
    const wipe = ease(span(p, .012, .06));
    reel.style.visibility = wipe > 0 ? 'visible' : 'hidden';
    reel.style.opacity = 1;
    reel.style.clipPath = `inset(${(b.y + b.h * (1 - wipe)) * k}px ${(W - b.x - b.w) * k}px ${(H - b.y - b.h) * k}px ${b.x * k}px)`;
    film.style.transform = `translateY(${(b.y + b.h / 2 - H / 2) * k}px) scale(${1 + k * .1})`;
    reel.classList.toggle('open', open > .98);
    // The ink only draws the title while it rests: risen in, unscrolled, at (near) its usual weight: the arc always drifts a little.
    ink?.frame(p < .001 && weight > 480 && revealed > 0 && now - revealed > 1600);
    if (p > .02) { if (!film.src) film.src = film.dataset.src; if (film.paused) film.play().catch(() => {}); } else if (!film.paused) film.pause();
}
requestAnimationFrame(frame);

// Full showreel with sound and controls, loaded only on request.
watch.addEventListener('click', () => {
    const box = document.createElement('dialog');
    box.className = 'x-dialog';
    box.innerHTML = `<video controls autoplay playsinline src="${watch.dataset.full}"></video><button type="button">Close</button>`;
    document.body.append(box);
    box.querySelector('button').onclick = () => box.close();
    box.onclick = (e) => { if (e.target === box) box.close(); };
    box.onclose = () => { box.remove(); window.lenis?.start(); };
    window.lenis?.stop();
    box.showModal();
});
