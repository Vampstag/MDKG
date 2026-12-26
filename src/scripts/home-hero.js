// The homepage hero: 3D title, arc of clips, and the hand-over to the showreel.
import { createArc } from './home-arc.js';

const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const span = (v, a, b) => Math.min(1, Math.max(0, (v - a) / (b - a)));

const $ = (s) => document.querySelector(s);
const hero = $('.x-hero'), pin = $('.x-pin'), h1 = $('.x-title'), caption = $('.x-caption');
const reel = $('.x-reel'), film = reel.querySelector('video'), watch = $('.x-watch');
const arc = createArc($('.x-arc'), caption, () => h1.offsetTop + h1.offsetHeight, still);
// The letters fall into place once the preloader has lifted, not behind it.
let shown = !document.getElementById('preloader');
addEventListener('preloaderDone', () => { shown = true; title?.start(); }, { once: true });
let title = null, live = true, last = performance.now();
if (!still) document.documentElement.classList.add('x-fly');

const measure = () => { arc.size(); title?.size(); };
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
    const b = arc.draw(dt, p > .001, open);
    title?.draw(span(p, 0, .75));
    if (still) return;
    caption.style.opacity = 1 - Math.min(1, p * 8);
    // The lead card becomes the showreel: it opens from exactly where that card sits.
    reel.style.visibility = p > .03 ? 'visible' : 'hidden';
    reel.style.opacity = span(p, .03, .1);
    reel.style.clipPath = `inset(${b.y * k}px ${(W - b.x - b.w) * k}px ${(H - b.y - b.h) * k}px ${b.x * k}px)`;
    film.style.transform = `translateY(${(b.y + b.h / 2 - H / 2) * k}px) scale(${1 + k * .1})`;
    reel.classList.toggle('open', open > .98);
    if (p > .02) { if (!film.src) film.src = film.dataset.src; if (film.paused) film.play().catch(() => {}); } else if (!film.paused) film.pause();
}
requestAnimationFrame(frame);

// The h1 paints first; the 3D version loads after it and takes its place.
import('./home-title.js').then((m) => m.createTitle($('.x-gl'), h1, [...document.querySelectorAll('.x-spark')], still)).then((t) => { title = t; if (shown) t?.start(); }).catch(() => {});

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
