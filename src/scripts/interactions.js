// Small interactions shared by every page. They add motion to what is already there and change no
// layout: card-to-case-study transition, press feedback, next project preview, picture reveals,
// the sliding menu line and the contact button. Styles are in src/styles/ux.css.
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

const start = () => [nextPreview, pictureReveals, menuLine, contactForm].forEach((run) => {
    try { run(); } catch (err) { console.error(err); }
});
if (document.readyState === 'complete') start(); else addEventListener('load', start);
