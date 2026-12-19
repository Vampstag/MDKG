/* Shared behaviour for the case study pages in portfolio/.
 *
 * Every block here was duplicated inline, near-verbatim, across all seven of
 * those pages. The logic was identical; only a handful of asset paths differed,
 * and those now come from data attributes on <body> instead of being baked into
 * each copy.
 *
 * Each initialiser is feature-detected against the markup it needs, so a page
 * that lacks a given section simply skips that block. That is what lets one file
 * serve pages with different section sets.
 */

(function () {
    'use strict';

    /* ---------------------------------------------------------------------
     * Preloader
     *
     * Gated on the page's genuine heavy assets (hero image, showreel video
     * metadata, footer fetch), not a fixed-duration timer. The bar climbs fast
     * to HOLD_AT for feel, then actually waits there until those settle. Each
     * asset has a 2.5s cap (3s for the footer) so one stalled request can't strand the page behind
     * the overlay.
     * ------------------------------------------------------------------- */
    function initPreloader() {
        const preloader = document.getElementById('preloader');
        if (!preloader) return;

        // The footer is rendered at build time (src/components/Footer.astro), so there is
        // nothing to fetch; null tells the injection step below to leave it alone.
        const footerPromise = Promise.resolve(null);
        // fetch() has no timeout of its own; without this a hung footer request keeps the overlay up forever.
        const footerGate = Promise.race([footerPromise.catch(() => {}), new Promise((resolve) => setTimeout(resolve, 3000))]);

        // Set per page via <body data-hero-image="...">; without it the hero
        // simply isn't part of the gate, rather than blocking on a bad URL.
        const heroSrc = document.body.dataset.heroImage;
        const heroImagePromise = new Promise((resolve) => {
            if (!heroSrc) { resolve(); return; }
            // Wait on the hero <img> itself when it is on the page: with a srcset it loads a
            // screen-sized copy, and a separate Image() of heroSrc would download the
            // full-size original on top of it.
            const heroEl = document.querySelector('.ed-hero-media img');
            const heroImg = heroEl || new Image();
            if (!heroEl) heroImg.src = heroSrc;
            if (heroImg.complete) { resolve(); return; }
            heroImg.addEventListener('load', resolve, { once: true });
            heroImg.addEventListener('error', resolve, { once: true });
            setTimeout(resolve, 2500);
        });

        const showreelVideoPromise = new Promise((resolve) => {
            const video = document.querySelector('#showreel .showreel-video, #showreel video');
            if (!video) { resolve(); return; }
            if (video.readyState >= 1) { resolve(); return; }
            video.addEventListener('loadedmetadata', resolve, { once: true });
            video.addEventListener('error', resolve, { once: true });
            setTimeout(resolve, 2500);
        });

        const counter = document.getElementById('counter');
        const bar = document.getElementById('bar');
        const phraseEl = preloader.querySelectorAll('.corner-text')[3] || null;
        const phrases = ['SYSTEM CHECK...', 'PREPARING ASSETS...', 'ALIGNING PIXELS...', 'OPTIMIZING UI...'];

        let currentProgress = 0;
        const HOLD_AT = 90;
        let assetsSettled = false;
        Promise.all([footerGate, heroImagePromise, showreelVideoPromise]).then(() => {
            assetsSettled = true;
        });

        function finishLoading() {
            preloader.classList.add('finished');
            document.body.style.overflow = 'auto';
            if (window.lenis) window.lenis.start();
            window.dispatchEvent(new CustomEvent('preloaderDone'));
        }

        function updateCounter() {
            const jump = Math.floor(Math.random() * 40) + 30;
            currentProgress += jump;
            const ceiling = assetsSettled ? 100 : HOLD_AT;
            if (currentProgress > ceiling) currentProgress = ceiling;

            if (counter) counter.innerText = currentProgress.toString().padStart(2, '0') + '%';
            if (bar) bar.style.width = currentProgress + '%';

            if (phraseEl) {
                let pIndex = Math.floor((currentProgress / 100) * phrases.length);
                if (pIndex >= phrases.length) pIndex = phrases.length - 1;
                phraseEl.innerText = phrases[pIndex];
            }

            const delay = currentProgress < ceiling ? Math.floor(Math.random() * 20) + 10 : 80;

            if (currentProgress < 100) {
                setTimeout(updateCounter, delay);
                return;
            }

            const counterWrapper = document.querySelector('.counter-wrapper');
            if (counterWrapper) counterWrapper.classList.add('fade-out');

            footerPromise.then((footerData) => {
                const tempDiv = document.createElement('div');
                tempDiv.innerHTML = footerData;
                tempDiv.querySelectorAll('[data-w-id]').forEach((el) => el.removeAttribute('data-w-id'));
                const footerContainer = document.getElementById('footer-container');
                if (footerContainer && footerData !== null) footerContainer.innerHTML = tempDiv.innerHTML;
                requestAnimationFrame(() => {
                    if (window.Webflow) {
                        Webflow.destroy();
                        Webflow.ready();
                        if (Webflow.require('ix2')) Webflow.require('ix2').init();
                    }
                    if (typeof window.initFooterGSAP === 'function') window.initFooterGSAP();
                    if (window.ScrollTrigger) ScrollTrigger.refresh();
                    setTimeout(finishLoading, 50);
                });
            }).catch(() => finishLoading());
        }

        document.body.classList.add('preloader-active');
        setTimeout(updateCounter, 50);
    }

    /* ---------------------------------------------------------------------
     * Sticky dot navigation
     *
     * Highlights the section currently in view, and fills a ring around the
     * active dot to show progress through that section specifically (not the
     * whole page).
     * ------------------------------------------------------------------- */
    function initStickyNav() {
        const navItems = document.querySelectorAll('.cs-nav-item');
        if (!navItems.length) return;

        const sections = document.querySelectorAll('section[id]');
        let activeSection = null;

        const observer = new IntersectionObserver((entries) => {
            entries.forEach((entry) => {
                if (!entry.isIntersecting) return;
                activeSection = entry.target;
                navItems.forEach((item) => {
                    item.classList.toggle('active', item.getAttribute('href') === `#${entry.target.id}`);
                });
            });
        }, { rootMargin: '-40% 0px -60% 0px' });

        sections.forEach((sec) => observer.observe(sec));

        const RING_CIRCUMFERENCE = 50.27; // 2 * PI * r(8), matching the SVG's viewBox
        let ticking = false;
        const updateRingProgress = () => {
            ticking = false;
            if (!activeSection) return;
            const rect = activeSection.getBoundingClientRect();
            const progress = Math.min(Math.max((-rect.top) / (rect.height - window.innerHeight || 1), 0), 1);
            const activeCircle = document.querySelector('.cs-nav-item.active .cs-nav-dot-ring circle');
            if (activeCircle) activeCircle.style.strokeDashoffset = RING_CIRCUMFERENCE * (1 - progress);
        };
        window.addEventListener('scroll', () => {
            if (!ticking) { ticking = true; requestAnimationFrame(updateRingProgress); }
        }, { passive: true });
    }

    /* ---------------------------------------------------------------------
     * Essence pull-quote
     *
     * Per-letter reveal scrubbed to scroll position. Scrubbing rather than a
     * one-shot play is what makes it reverse cleanly on scroll-up.
     * ------------------------------------------------------------------- */
    function initEssenceReveal() {
        const quote = document.getElementById('essence-quote');
        if (!quote) return;

        if (typeof gsap === 'undefined' || typeof ScrollTrigger === 'undefined') {
            setTimeout(initEssenceReveal, 50);
            return;
        }
        gsap.registerPlugin(ScrollTrigger);

        // Read the source HTML (not textContent) so the manual <br> line breaks
        // survive — textContent drops tags entirely, which let two words on either
        // side of a <br> collapse together with no space between them once rebuilt.
        // Collapse whitespace/indentation around the remaining text nodes, otherwise
        // newlines and leading spaces turn into stray empty/space spans that break centering.
        const originalHTML = quote.innerHTML.replace(/[ \t\n\r]+/g, ' ').trim();

        // Split on <br> first to preserve the forced line breaks, then wrap each
        // WORD within a line in its own span (word-level, not per-character) so the
        // browser still wraps lines normally between words instead of splitting mid-word.
        quote.innerHTML = originalHTML
            .split(/<br\s*\/?>/i)
            .map((line) => line.trim()
                .split(' ')
                .filter(Boolean)
                .map((word) => `<span class="essence-word-wrap" style="display:inline-block; overflow:hidden; vertical-align:top;"><span class="essence-word" style="opacity:0.08; display:inline-block; font-weight:800; transform:translateY(30px);">${word}</span></span>`)
                .join(' ')
            )
            .join('<br>');

        const words = quote.querySelectorAll('.essence-word');

        gsap.to(words, {
            opacity: 1,
            y: 0,
            duration: 0.4, // shorter than the gap between words, so each word's transition finishes before the next starts
            stagger: 4 / words.length, // wide gap between words so each reveal reads as a distinct step, not a blurred sweep
            ease: 'none',
            scrollTrigger: {
                trigger: quote,
                start: 'top 95%',   // reveal starts as soon as the quote first appears at the bottom
                end: 'bottom 60%',  // finishes well after the quote has scrolled up, so it plays out slowly
                scrub: 0.3 // ties progress directly to scroll position, so scrolling up reverses it (text-out)
            }
        });
    }

    /* ---------------------------------------------------------------------
     * Hero entrance
     * ------------------------------------------------------------------- */
    function initHero() {
        if (!document.querySelector('.cs-anim-el')) return;

        if (typeof gsap === 'undefined') {
            setTimeout(initHero, 50);
            return;
        }

        // The elements start at opacity:0 inline in the markup, so this is what makes
        // them appear at all. That also means the reduced-motion path can't just skip
        // the tween: it has to set the end state directly, or the hero stays invisible.
        const revealed = { y: 0, opacity: 1, clipPath: 'inset(0% 0 0 0)' };

        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            gsap.set('.cs-anim-el', revealed);
            return;
        }

        // House clip-path wipe (see Entrance Motion Standard in css/style.css). This
        // used to be a 1.5s blur+scale reveal, which read as a different animation
        // language from every other reveal on the site; duration/ease/stagger now
        // match the shared standard.
        gsap.fromTo('.cs-anim-el',
            { y: 30, opacity: 0, clipPath: 'inset(100% 0 0 0)' },
            {
                ...revealed,
                duration: 0.7,
                stagger: 0.05,
                ease: 'power2.out',
                delay: 0.1,
                clearProps: 'clipPath'
            }
        );
    }

    /* ---------------------------------------------------------------------
     * Approach slider
     *
     * Swipe strip for the Creative Approach clips (.approach-slider; styles in
     * style.css, "Approach slider"). Controls hide themselves when everything
     * already fits, so an item with a single clip shows no dead arrows.
     * ------------------------------------------------------------------- */
    function initApproachSliders() {
        const sliders = document.querySelectorAll('.approach-slider');
        if (!sliders.length) return;

        if (typeof Swiper === 'undefined') {
            setTimeout(initApproachSliders, 50);
            return;
        }

        sliders.forEach((el) => {
            if (el.swiper) return;
            const scope = el.closest('.solution-video-player') || el.parentElement;
            const controls = scope.querySelector('.approach-slider-controls');

            const swiper = new Swiper(el, {
                slidesPerView: 'auto',
                spaceBetween: 24,
                grabCursor: true,
                speed: 450,
                keyboard: { enabled: true },
                // The clips are tall and the page scrolls vertically: favour page scroll
                // on a mostly-vertical drag instead of holding it for the slider.
                touchAngle: 25,
                threshold: 5,
                // Re-measure when slide contents resize (videos load, fonts settle).
                observer: true,
                observeParents: true,
                observeSlideChildren: true,
                pagination: { el: scope.querySelector('.swiper-pagination'), clickable: true },
                navigation: {
                    prevEl: scope.querySelector('.approach-nav-prev'),
                    nextEl: scope.querySelector('.approach-nav-next')
                },
                breakpoints: { 768: { spaceBetween: 32 } }
            });

            const syncLock = () => { if (controls) controls.hidden = swiper.isLocked; };
            swiper.on('lock', syncLock);
            swiper.on('unlock', syncLock);
            syncLock();
            requestAnimationFrame(() => { swiper.update(); syncLock(); });
            window.addEventListener('load', () => { swiper.update(); syncLock(); });

            // A clip that slides out of view shouldn't keep playing behind the next one.
            swiper.on('slideChange', () => {
                el.querySelectorAll('video').forEach((v) => { if (!v.paused) v.pause(); });
            });
        });
    }

    /* ---------------------------------------------------------------------
     * Reel pair ("From Teaser to Story" pattern)
     *
     * .teaser-story-slider holds two vertical reels: side by side and static on
     * desktop, one-at-a-time swipeable on phones. Swiper is only instantiated
     * below the 768px breakpoint and torn down again if the viewport grows past
     * it, so desktop never has swipe/drag behaviour on the pair. Shared by
     * Torch x Gundam and Andrea Bocelli (it used to live inline in Gundam).
     * ------------------------------------------------------------------- */
    function initTeaserStorySlider() {
        const el = document.querySelector('.teaser-story-slider');
        if (!el) return;

        if (typeof Swiper === 'undefined') {
            setTimeout(initTeaserStorySlider, 50);
            return;
        }

        const mq = window.matchMedia('(max-width: 767px)');
        let instance = null;

        const sync = () => {
            if (mq.matches && !instance) {
                instance = new Swiper(el, {
                    slidesPerView: 1,
                    pagination: { el: '.teaser-story-pagination', clickable: true },
                    // The reels are tall (9:16) in a normal scrolling page. touchAngle
                    // narrows the horizontal-swipe cone so a mostly-vertical drag is read
                    // as page scroll immediately instead of being held for evaluation, and
                    // threshold adds a small dead zone before Swiper claims the gesture.
                    touchAngle: 25,
                    threshold: 5,
                    observer: true,
                    observeParents: true
                });
                // If the container was measured at 0 width at init (section not laid out
                // yet), Swiper falls back to a placeholder slide size that blew up the
                // second reel; re-measure once layout has settled.
                requestAnimationFrame(() => instance?.update());
                setTimeout(() => instance?.update(), 300);
                // Same auto-advancing pill pagination as the other sliders; holds still while a reel plays.
                window.initEditorialAutoplay?.(instance);
            } else if (!mq.matches && instance) {
                instance.destroy(true, true);
                instance = null;
            }
        };
        sync();
        mq.addEventListener('change', sync);
    }

    function init() {
        initPreloader();
        initStickyNav();
        initEssenceReveal();
        initHero();
        initApproachSliders();
        initTeaserStorySlider();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
