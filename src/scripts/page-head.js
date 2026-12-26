// The editorial page head (components/PageHead.astro): sets the title as wide as the page, brings
// it in once the page is showing, and hands it to the same pointer ink as the homepage title.
import { createInk } from './home-ink.js';

const head = document.querySelector('[data-ph]');
if (head) {
    const title = head.querySelector('.ph-title');
    const words = [...title.querySelectorAll('.ph-word > span')];
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

    // Fit: measure the words at a known size, then scale so they fill the line. A tall cap keeps
    // a short word from towering over a short screen.
    const fit = () => {
        title.style.setProperty('--size', '100px');
        const cs = getComputedStyle(title);
        const width = head.clientWidth - parseFloat(getComputedStyle(head).paddingLeft) - parseFloat(getComputedStyle(head).paddingRight);
        const stacked = cs.flexDirection === 'column';
        const range = document.createRange();
        const sizes = words.map((w) => { range.selectNodeContents(w); return range.getBoundingClientRect().width; });
        const gap = parseFloat(cs.columnGap) || 0;
        const natural = stacked ? Math.max(...sizes) : sizes.reduce((a, b) => a + b, 0) + gap * (sizes.length - 1);
        const size = Math.min(100 * width / natural * .995, innerHeight * .4);
        title.style.setProperty('--size', `${size.toFixed(2)}px`);
    };
    fit();
    addEventListener('resize', fit);
    document.fonts.ready.then(fit);

    // Entrance, after the preloader or the curtain.
    let revealed = 0;
    const reveal = () => {
        if (revealed) return;
        revealed = performance.now();
        requestAnimationFrame(() => head.classList.add('ph-in'));
    };
    if (!still) {
        head.classList.add('ph-fly');
        addEventListener('preloaderDone', reveal, { once: true });
        if (!document.getElementById('preloader')) requestAnimationFrame(reveal);
        setTimeout(reveal, 3000);
    } else {
        revealed = 1;
    }

    // Ink, for a mouse, once the words have landed and while the head is on screen.
    if (!still && matchMedia('(hover: hover) and (pointer: fine)').matches) {
        const rgb = getComputedStyle(title).color.match(/[\d.]+/g).slice(0, 3).map((v) => v / 255);
        const ink = createInk(head, title, words, rgb);
        let visible = true;
        new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(head);
        const loop = (now) => {
            requestAnimationFrame(loop);
            ink.frame(visible && revealed > 0 && now - revealed > 1600);
        };
        requestAnimationFrame(loop);
    }
}
