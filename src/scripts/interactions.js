// Small interactions shared by every page. They add motion to what is already there and change no
// layout: card-to-case-study transition, press feedback, next project preview, picture reveals,
// the sliding menu line, the contact button, the cursor, picture parallax and the hover reveal.
// Styles are in src/styles/ux.css.
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const canHover = matchMedia('(hover: hover) and (pointer: fine)').matches;
const EASE = 'cubic-bezier(.19, 1, .22, 1)';

/* 1. Card to case study: the clicked picture grows to fill the screen and lands as the hero.
   Runs only in browsers with cross-page view transitions; everywhere else script.js plays the
   black curtain as before. The arriving half is in BaseLayout.astro. */
const canMorph = !still && 'PageRevealEvent' in window && 'CSSViewTransitionRule' in window;
let morphing = null;
window.mdkgMorph = (link) => {
    if (!canMorph || !/^\/portfolio\/\d{4}\//.test(link.pathname)) return false;
    const card = link.closest('.x-card, .work-card, .blog-main-wrapper');
    const picture = link.closest('.next-project-link') ? document.querySelector('.next-preview.is-visible')
        : card?.matches('.x-card') ? card
        : card?.querySelector('.portfolio-cycle-img.is-active, .work-card__image, img.paralax-image');
    // A drifting picture (8. below) is drawn larger than its card: settle it first, so the morph
    // starts from exactly the picture that was showing.
    if (picture?.classList.contains('is-drift')) { picture.style.translate = '0 0'; picture.style.scale = '1'; picture.classList.remove('is-drift'); }
    const r = picture?.getBoundingClientRect();
    if (!r || r.width < 80 || r.height < 60 || r.bottom < 40 || r.top > innerHeight - 40) return false;
    try { sessionStorage.setItem('mdkg-morph', JSON.stringify([r.left, r.top, r.width, r.height])); } catch { return false; }
    const rule = document.createElement('style');
    rule.textContent = '@view-transition { navigation: auto; }';
    document.head.append(rule);
    picture.style.viewTransitionName = 'case-hero';
    morphing = { rule, picture };
    return true;
};
// Coming back with the browser's back button can restore this page exactly as it was left.
addEventListener('pageshow', (e) => {
    if (!e.persisted || !morphing) return;
    morphing.rule.remove();
    morphing.picture.style.viewTransitionName = '';
    morphing = null;
});

/* 2. Press feedback for touch, where hover effects never show. */
if (!still) {
    const PRESS = '.x-card, .work-card, .blog-main-wrapper .image-wrap, .next-project-link, .btn-submit, .premium-soft-cta-btn, '
        + '.button-normal-black-wrapper-2, .button-normal-white-wrapper-2, .back-to-top, .view-btn, .filter-trigger, .cs-share-btn';
    let held = null;
    const release = () => {
        if (!held) return;
        const { el, timer, depth } = held;
        held = null;
        clearTimeout(timer);
        const from = getComputedStyle(el).scale;
        el.getAnimations().filter((a) => a.id === 'press').forEach((a) => a.cancel());
        el.animate({ scale: [from === 'none' ? depth : from, 1] }, { duration: 420, easing: EASE });
    };
    addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'mouse') return;
        const el = e.target.closest?.(PRESS);
        if (!el) return;
        const depth = el.offsetWidth > 200 ? .97 : .94;
        // The short wait keeps cards still when the finger is only starting a scroll.
        const timer = setTimeout(() => {
            el.animate({ scale: [1, depth] }, { duration: 160, easing: 'ease-out', fill: 'forwards' }).id = 'press';
        }, 60);
        held = { el, timer, depth };
    }, { passive: true });
    addEventListener('pointerup', release);
    addEventListener('pointercancel', () => { if (held) { clearTimeout(held.timer); release(); } });
}

/* 3. Next project: its picture follows the cursor sideways, always above the title or, when there is
   no room there, below it. It never covers the words. */
function nextPreview() {
    const link = document.querySelector('.next-project-link[data-preview]');
    if (!link || !canHover) return;
    const box = document.createElement('div'), img = new Image();
    box.className = 'list-preview next-preview';
    box.setAttribute('aria-hidden', 'true');
    img.alt = ''; img.className = 'is-on'; img.style.objectPosition = link.dataset.previewPosition || 'center';
    box.append(img); document.body.append(box);
    new IntersectionObserver(([e], io) => { if (e.isIntersecting) { img.src = link.dataset.preview; io.disconnect(); } }, { rootMargin: '600px' }).observe(link);

    let tx = 0, x = 0, y = 0, on = false, raf = 0;
    const place = () => {
        const w = box.offsetWidth, h = box.offsetHeight, words = link.getBoundingClientRect();
        const above = words.top - h - 20;
        return [Math.min(Math.max(tx - w / 2, 12), innerWidth - w - 12), above > 90 ? above : words.bottom + 20];
    };
    const tick = () => {
        const [a, b] = place(), k = still ? 1 : .18;
        x += (a - x) * k; y += (b - y) * k;
        box.style.transform = `translate3d(${x}px, ${y}px, 0)`;
        raf = on ? requestAnimationFrame(tick) : 0;
    };
    const hide = () => { on = false; box.classList.remove('is-visible'); };
    link.addEventListener('mouseenter', (e) => {
        if (!img.naturalWidth) return;
        tx = e.clientX; [x, y] = place(); on = true;
        box.classList.add('is-visible');
        raf ||= requestAnimationFrame(tick);
    });
    link.addEventListener('mousemove', (e) => { tx = e.clientX; });
    link.addEventListener('mouseleave', hide);
    addEventListener('scroll', () => { if (on && !link.matches(':hover')) hide(); }, { passive: true });
}

/* 4. Case study pictures open from the bottom, once. The hidden state only exists inside a paused
   animation, so a picture can never stay hidden if something here fails. */
function pictureReveals() {
    if (still || !document.querySelector('.ed-hero')) return;
    const waiting = new Map();
    const io = new IntersectionObserver((entries) => entries.forEach((e) => {
        if (!e.isIntersecting) return;
        waiting.get(e.target).forEach((a) => a.play());
        io.unobserve(e.target);
    }), { rootMargin: '0px 0px -8% 0px' });
    document.querySelectorAll('.aw-frame, .bento-item, .as-pair__frame, .pr-tile').forEach((el) => {
        if (el.closest('.swiper') || el.getBoundingClientRect().top < innerHeight) return;
        const time = { duration: 1000, easing: EASE, fill: 'backwards' };
        const moves = [el.animate({ clipPath: ['inset(22% 0 0 0)', 'inset(0 0 0 0)'] }, time)];
        const media = el.querySelector(':scope > img, :scope > video');
        if (media && !el.matches('.aw-frame--web')) moves.push(media.animate({ scale: [1.08, 1] }, time));
        moves.forEach((a) => a.pause());
        waiting.set(el, moves);
        io.observe(el);
    });
}

/* 5. One line under the menu that slides between links and rests under the current page. */
function menuLine() {
    const nav = document.querySelector('.navbar .desktop.w-nav-menu');
    const links = nav && [...nav.querySelectorAll('.navigation-link')];
    if (!links?.length || !canHover || still) return;
    const line = document.createElement('span');
    line.className = 'nav-glide';
    nav.append(line);
    const current = () => links.find((l) => l.classList.contains('w--current'));
    let shown = false;
    const to = (link, jump) => {
        if (!link) { line.style.scale = '0 1'; shown = false; return; }
        const own = link.querySelector('.line-below');
        const a = nav.getBoundingClientRect(), b = link.querySelector('.nav-text-wrapper').getBoundingClientRect();
        line.style.transition = jump || !shown ? 'scale .3s ease' : '';
        line.style.top = `${link.getBoundingClientRect().top - a.top + own.offsetTop}px`;
        line.style.left = `${b.left - a.left}px`; line.style.width = `${b.width}px`; line.style.scale = '1 1';
        shown = true;
    };
    to(current(), true);
    nav.classList.add('has-glide');
    links.forEach((l) => { l.addEventListener('mouseenter', () => to(l)); l.addEventListener('focus', () => to(l)); });
    nav.addEventListener('mouseleave', () => to(current()));
    nav.addEventListener('focusout', (e) => { if (!nav.contains(e.relatedTarget)) to(current()); });
    addEventListener('resize', () => to(current(), true));
    document.fonts?.ready.then(() => to(current(), true));
}

/* 6. Contact form: sent in place on every page, and the button says what is happening.
   Formspree loads when someone starts filling the form in. If it cannot load, the form still
   posts the ordinary way. */
function contactForm() {
    let started = false;
    document.addEventListener('focusin', (e) => {
        const form = e.target.closest?.('#wf-form-Email-Form');
        if (!form || started) return;
        started = true;
        const button = form.querySelector('[type="submit"]'), label = button.value;
        let back;
        const script = document.createElement('script');
        script.src = 'https://unpkg.com/@formspree/ajax@1';
        script.onload = () => window.formspree('initForm', {
            formElement: form, formId: 'xqenneyy',
            disable: () => { clearTimeout(back); form.setAttribute('aria-busy', 'true'); button.disabled = true; button.value = 'Sending...'; },
            enable: () => { form.removeAttribute('aria-busy'); button.disabled = false; if (button.value === 'Sending...') button.value = label; },
            onSuccess: () => {
                form.reset();
                button.value = 'Sent \u2713';
                if (!still) button.animate({ scale: [.96, 1.02, 1] }, { duration: 500, easing: 'ease-out' });
                back = setTimeout(() => { button.value = label; }, 4000);
            },
        });
        window.formspree ||= function () { (window.formspree.q ||= []).push(arguments); };
        document.body.append(script);
    });
}

/* 7. Cursor: a sprayed stroke that inverts what is under it trails the pointer like a comet: long when
   it moves fast, a small point when it rests. Over links and buttons a ring joins it; over a card
   that can be opened ("View") or a clip in the hero carousel ("Drag") it gives way to a label.
   Mouse and trackpad only; the system pointer comes back over form fields. */
function cursor() {
    if (still || !canHover) return;
    const LABELS = [['.x-card', 'Drag'], ['.work-card, .blog-main-wrapper .image-wrap, .journal-card, .next-project-link', 'View']];
    const el = document.createElement('div');
    el.className = 'mdkg-cursor';
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML = '<span></span>';
    const trail = document.createElement('canvas');
    trail.className = 'mdkg-trail';
    trail.setAttribute('aria-hidden', 'true');
    document.body.append(trail, el);
    document.documentElement.classList.add('has-cursor');
    const text = el.firstChild, pen = trail.getContext('2d');
    const fit = () => {
        const d = Math.min(devicePixelRatio || 1, 2);
        trail.width = innerWidth * d; trail.height = innerHeight * d;
        pen.setTransform(d, 0, 0, d, 0, 0);
    };
    fit(); addEventListener('resize', fit);

    // Spray grain: a still field of specks the stroke is cut through, so the trail reads as paint
    // sprayed onto the page, with a speckled edge, rather than a flat vector line. It is fixed to
    // the screen, like grain in paper, so it does not shimmer as the stroke moves over it.
    const grain = document.createElement('canvas');
    grain.width = grain.height = 256;
    const g = grain.getContext('2d'), speck = g.createImageData(256, 256);
    for (let i = 0; i < speck.data.length; i += 4) {
        const r = Math.random();
        speck.data[i] = speck.data[i + 1] = speck.data[i + 2] = 255;
        speck.data[i + 3] = r < .22 ? 0 : Math.min(255, (r - .22) * 1.5 * 255);
    }
    g.putImageData(speck, 0, 0);
    const spray = pen.createPattern(grain, 'repeat');

    // The stroke is the pointer's last few positions; its head chases the pointer a little, so a
    // flick draws out a long tail and stopping pulls it back into a point.
    const N = 16, W = 13, HEAD = 6, pts = [];
    let x = -100, y = -100, hx = x, hy = y, running = false, idle = 0, hidden = false;
    const draw = () => {
        hx += (x - hx) * .42; hy += (y - hy) * .42;
        el.style.translate = `${hx}px ${hy}px`;
        pts.unshift([hx, hy]); pts.length = Math.min(pts.length, N);
        pen.clearRect(0, 0, innerWidth, innerHeight);
        if (!hidden) {
            let x0 = hx, y0 = hy, x1 = hx, y1 = hy;
            pen.lineCap = 'round'; pen.strokeStyle = '#fff';
            for (let i = pts.length - 1; i > 0; i--) {
                const k = 1 - i / N, [ax, ay] = pts[i], [bx, by] = pts[i - 1];
                x0 = Math.min(x0, ax); y0 = Math.min(y0, ay); x1 = Math.max(x1, ax); y1 = Math.max(y1, ay);
                // A wide, faint pass for the overspray, then the core.
                pen.globalAlpha = .28 * k; pen.lineWidth = W * 1.9 * k ** .8;
                pen.beginPath(); pen.moveTo(ax, ay); pen.lineTo(bx, by); pen.stroke();
                pen.globalAlpha = .9 * k ** .7; pen.lineWidth = W * k ** 1.1;
                pen.beginPath(); pen.moveTo(ax, ay); pen.lineTo(bx, by); pen.stroke();
            }
            // Cut the stroke through the specks, only where it is.
            const m = W * 1.2;
            pen.save();
            pen.beginPath(); pen.rect(x0 - m, y0 - m, x1 - x0 + m * 2, y1 - y0 + m * 2); pen.clip();
            pen.globalAlpha = 1; pen.globalCompositeOperation = 'destination-in';
            pen.fillStyle = spray; pen.fillRect(x0 - m, y0 - m, x1 - x0 + m * 2, y1 - y0 + m * 2);
            pen.restore();
            pen.globalAlpha = 1; pen.globalCompositeOperation = 'source-over';
            pen.fillStyle = '#fff'; pen.beginPath(); pen.arc(hx, hy, HEAD, 0, 7); pen.fill();
        }
        const settled = Math.abs(x - hx) + Math.abs(y - hy) < .2 && pts.every(([a, b]) => Math.abs(a - hx) + Math.abs(b - hy) < .2);
        idle = settled ? idle + 1 : 0;
        running = idle < 3;
        if (running) requestAnimationFrame(draw);
    };
    const wake = () => { if (!running) { running = true; requestAnimationFrame(draw); } };
    addEventListener('pointermove', (e) => {
        if (e.pointerType !== 'mouse') return;
        x = e.clientX; y = e.clientY;
        // A jump (first move, or coming back into the window) starts a fresh stroke, not a streak across the page.
        if (hx < -50 || Math.hypot(x - hx, y - hy) > 400) { hx = x; hy = y; pts.length = 0; }
        el.classList.remove('is-out'); trail.classList.remove('is-out');
        wake();
    }, { passive: true });
    document.documentElement.addEventListener('mouseleave', () => { el.classList.add('is-out'); trail.classList.add('is-out'); });
    document.addEventListener('pointerover', (e) => {
        const t = e.target;
        const label = LABELS.find(([sel]) => t.closest?.(sel))?.[1];
        el.classList.toggle('is-label', !!label);
        if (label) text.textContent = label;
        el.classList.toggle('is-link', !label && !!t.closest?.('a, button, [role="button"], label, select, summary'));
        const off = !!t.closest?.('input, textarea, iframe');
        el.classList.toggle('is-off', off);
        hidden = !!label || off;
        wake();
    });
    addEventListener('pointerdown', () => el.classList.add('is-down'));
    addEventListener('pointerup', () => el.classList.remove('is-down'));
}

/* 8. Pictures in cards drift a little slower than the page, so they read as a layer behind it.
   The picture is drawn a touch larger and moved with the translate property, which composes with
   the hover zoom (transform) instead of fighting it. Cards rendered later (portfolio filters, the
   journal list) are picked up as they appear. */
function parallax() {
    if (still) return;
    const SEL = '.work-card__image-wrapper > img, .work-card__image-wrapper > picture > img, .work-card__image-wrapper > video, '
        + '.blog-main-wrapper .image-wrap img, .journal-card__image-wrapper img';
    const live = new Set(), seen = new WeakSet();
    let ticking = false;
    const io = new IntersectionObserver((entries) => {
        entries.forEach((e) => (e.isIntersecting ? live.add(e.target) : live.delete(e.target)));
        tick();
    });
    const draw = () => {
        ticking = false;
        const H = innerHeight;
        live.forEach((img) => {
            const r = img.parentElement.getBoundingClientRect();
            const p = Math.min(1, Math.max(0, (H - r.top) / (H + r.height)));
            img.style.translate = `0 ${((p - .5) * -r.height * .08).toFixed(1)}px`;
        });
    };
    const tick = () => { if (!ticking && live.size) { ticking = true; requestAnimationFrame(draw); } };
    const scan = () => document.querySelectorAll(SEL).forEach((img) => {
        if (seen.has(img)) return;
        seen.add(img);
        img.classList.add('is-drift');
        io.observe(img);
    });
    scan();
    let later;
    new MutationObserver(() => { clearTimeout(later); later = setTimeout(scan, 120); }).observe(document.body, { childList: true, subtree: true });
    addEventListener('scroll', tick, { passive: true });
    window.lenis?.on?.('scroll', tick);
}

/* 9. Hovering a project or a journal entry: the picture eases in closer and the title rolls up to
   a fresh copy of itself. The title is split the first time it is hovered, so cards rendered
   later get it too. */
function hoverReveal() {
    if (still || !canHover) return;
    const CARDS = '.work-card, .blog-main-wrapper, .journal-card';
    const TITLES = '.work-card__title, .portfolio-title-link, .journal-card__title';
    document.addEventListener('pointerover', (e) => {
        const title = e.target.closest?.(CARDS)?.querySelector(TITLES);
        if (!title || title.querySelector('.roll')) return;
        const html = title.innerHTML.trim();
        title.innerHTML = `<span class="roll"><span>${html}</span><span aria-hidden="true">${html}</span></span>`;
    });
}

const start = () => [nextPreview, pictureReveals, menuLine, contactForm, cursor, parallax, hoverReveal].forEach((run) => {
    try { run(); } catch (err) { console.error(err); }
});
if (document.readyState === 'complete') start(); else addEventListener('load', start);
